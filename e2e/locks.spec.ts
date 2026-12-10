import { test, expect, type Browser, type Page } from '@playwright/test';
import { admin, ALICE, BOB, clientAs, login, seedPacket } from './support';

async function twoUsers(browser: Browser, packetId: string): Promise<[Page, Page]> {
  const pa = await (await browser.newContext()).newPage();
  const pb = await (await browser.newContext()).newPage();
  await login(pa, ALICE);
  await login(pb, BOB);
  await pa.goto(`/packets/${packetId}`);
  await pb.goto(`/packets/${packetId}`);
  for (const p of [pa, pb]) await p.getByRole('button', { name: /^1\. / }).click();
  return [pa, pb];
}

const clue1 = (p: Page) => p.getByRole('textbox', { name: 'Clue 1', exact: true });

/** Click into clue 1 and wait until the lock is ours and the field is editable. */
async function startEditing(p: Page) {
  await clue1(p).click();
  await expect(p.getByRole('button', { name: 'Done', exact: true })).toBeVisible();
  await expect(clue1(p)).toHaveAttribute('contenteditable', 'true');
  await expect(clue1(p)).toBeFocused();
}

test('second editor sees lock and cannot type', async ({ browser }) => {
  const { packetId } = await seedPacket(`E2E lock ${Date.now()}`);
  const [alice, bob] = await twoUsers(browser, packetId);
  await clue1(alice).click();
  await expect(alice.getByRole('button', { name: 'Done', exact: true })).toBeVisible();
  await expect(bob.getByTitle(`${ALICE.name} is editing this`).first()).toBeVisible({ timeout: 3000 });
  await expect(clue1(bob)).toHaveAttribute('contenteditable', 'false');
  await expect(bob.getByRole('button', { name: 'Start editing', exact: true })).toHaveCount(0);
});

test('edits appear for the other user', async ({ browser }) => {
  const { packetId } = await seedPacket(`E2E live ${Date.now()}`);
  const [alice, bob] = await twoUsers(browser, packetId);
  await startEditing(alice);
  await alice.keyboard.type('Hello (*) world');
  await expect(clue1(bob)).toHaveText('Hello (*) world', { timeout: 4000 });
  const preview = bob.getByRole('complementary', { name: 'Preview' });
  await expect(preview.locator('span', { hasText: 'Hello (*)' }).first()).toHaveCSS('font-weight', '700');
});

test('lock released on Done', async ({ browser }) => {
  const { packetId } = await seedPacket(`E2E done ${Date.now()}`);
  const [alice, bob] = await twoUsers(browser, packetId);
  await startEditing(alice);
  await alice.keyboard.type('Mine');
  await expect(alice.getByText('Saved')).toBeVisible({ timeout: 5000 });
  await alice.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(bob.getByTitle(`${ALICE.name} is editing this`)).toHaveCount(0, { timeout: 4000 });
  await startEditing(bob);
  await bob.keyboard.press('End');
  await bob.keyboard.type(' and Bob');
  await expect(clue1(alice)).toHaveText('Mine and Bob', { timeout: 5000 });
});

test('lost lock shows banner and keeps the text', async ({ browser }) => {
  const { packetId, itemId } = await seedPacket(`E2E lost ${Date.now()}`);
  const [alice] = await twoUsers(browser, packetId);
  await clue1(alice).click();
  await expect(alice.getByRole('button', { name: 'Done', exact: true })).toBeVisible();
  // Alice's laptop "sleeps": her heartbeat goes stale and Bob takes the question.
  await admin().from('locks').update({ heartbeat_at: new Date(Date.now() - 120_000).toISOString() }).eq('lock_key', `item:${itemId}`);
  const bob = await clientAs(BOB);
  const { data: holder } = await bob.rpc('acquire_lock', { p_key: `item:${itemId}`, p_packet: packetId });
  const { data: { user } } = await bob.auth.getUser();
  expect(holder).toBe(user!.id);
  await alice.keyboard.type('Unsaved words');
  await expect(alice.getByRole('alert').filter({ hasText: 'Not saved — someone else has this question now.' })).toBeVisible({ timeout: 8000 });
  await expect(clue1(alice)).toHaveText('Unsaved words');
});

test('non-admins cannot open the admin page', async ({ page }) => {
  await login(page, BOB);
  const res = await page.goto('/admin');
  expect(res?.status()).toBe(404);
});
