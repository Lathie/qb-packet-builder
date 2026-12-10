import { test, expect, type Browser, type Page } from '@playwright/test';
import { ALICE, BOB, login, seedPacket } from './support';

async function twoUsers(browser: Browser, packetId: string): Promise<[Page, Page]> {
  const pa = await (await browser.newContext()).newPage();
  const pb = await (await browser.newContext()).newPage();
  await login(pa, ALICE);
  await login(pb, BOB);
  for (const p of [pa, pb]) {
    await p.goto(`/packets/${packetId}`);
    await p.getByRole('button', { name: /^1\. / }).click();
  }
  return [pa, pb];
}

const clue1 = (p: Page) => p.getByRole('textbox', { name: 'Clue 1', exact: true });

async function commentOnClue1(p: Page, text: string) {
  await clue1(p).hover();
  await p.getByRole('button', { name: 'Comment on Clue 1' }).click();
  await p.getByRole('textbox', { name: 'Comment on Clue 1' }).fill(text);
  await p.getByRole('button', { name: 'Post', exact: true }).click();
}

test('bob comments while alice edits', async ({ browser }) => {
  const { packetId } = await seedPacket(`E2E comment ${Date.now()}`);
  const [alice, bob] = await twoUsers(browser, packetId);
  await clue1(alice).click();
  await expect(alice.getByRole('button', { name: 'Done', exact: true })).toBeVisible();

  await commentOnClue1(bob, 'Too easy?');

  const tab = alice.getByRole('tab', { name: /Comments \(1\)/ });
  await expect(tab).toBeVisible({ timeout: 5000 });
  await tab.click();
  const card = alice.getByRole('article').filter({ hasText: 'Too easy?' });
  await expect(card).toContainText('Clue 1');
  await expect(card).toContainText(BOB.name);
  // Alice still holds her edit lock.
  await expect(alice.getByRole('button', { name: 'Done', exact: true })).toBeVisible();
  await expect(alice.getByRole('button', { name: '1 open comment on Clue 1' })).toBeVisible();
});

test('resolve updates the other user live', async ({ browser }) => {
  const { packetId } = await seedPacket(`E2E resolve ${Date.now()}`);
  const [alice, bob] = await twoUsers(browser, packetId);
  await commentOnClue1(bob, 'Please fix the power mark');
  await expect(bob.getByRole('button', { name: /^1\. .*1 open comments/ })).toBeVisible({ timeout: 5000 });

  await alice.getByRole('tab', { name: /Comments/ }).click();
  await alice.getByRole('article').filter({ hasText: 'Please fix the power mark' }).getByRole('button', { name: 'Resolve' }).click();

  await expect(bob.getByRole('button', { name: /^1\. .*open comments/ })).toHaveCount(0, { timeout: 5000 });
  await expect(bob.getByRole('button', { name: 'Show resolved (1)' })).toBeVisible();
});
