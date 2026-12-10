import { test, expect } from '@playwright/test';
import { admin, ALICE, login, seedPacket } from './support';
import { emptyTossup } from '../src/lib/model/factories';

test('dragging while editing the header keeps the header lock', async ({ page }) => {
  const { packetId } = await seedPacket(`E2E header drag ${Date.now()}`);
  const { data: second, error } = await admin().from('packet_items')
    .insert({ packet_id: packetId, kind: 'tossup', section: 'tossups', position: 2, content: emptyTossup(ALICE.name) }).select('id').single();
  if (error) throw error;

  await login(page, ALICE);
  await page.goto(`/packets/${packetId}`);
  await page.getByRole('button', { name: /Header and packet settings/ }).click();
  await page.getByRole('button', { name: 'Start editing', exact: true }).click();
  const header = page.locator('#header-lines');
  await expect(header).not.toHaveAttribute('readonly', '');
  await header.press('End');
  await header.pressSequentially(' A');

  // Drag tossup 2 above tossup 1 with the header still open.
  const rows = page.getByRole('navigation', { name: 'Packet contents' }).getByRole('listitem');
  const from = await rows.nth(1).boundingBox();
  const to = await rows.nth(0).boundingBox();
  await page.mouse.move(from!.x + 20, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(from!.x + 20, from!.y - 10, { steps: 5 });
  await page.mouse.move(to!.x + 20, to!.y + 2, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () =>
    (await admin().from('packet_items').select('position').eq('id', second.id).single()).data?.position).toBe(1);

  // After a drop the drag library puts focus back on the handle; click back into the header like a person would.
  await header.click();
  await header.press('End');
  await header.pressSequentially('B');
  await expect(page.getByText('Saved')).toBeVisible({ timeout: 5000 });
  await expect(page.getByText(/Not saved/)).toHaveCount(0);
  await expect.poll(async () => (await admin().from('packets').select('header').eq('id', packetId).single()).data?.header.join('\n'))
    .toMatch(/ AB$/);

  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect.poll(async () => (await admin().from('locks').select('lock_key').eq('packet_id', packetId)).data?.length).toBe(0);
});
