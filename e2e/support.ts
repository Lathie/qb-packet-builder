import { createClient } from '@supabase/supabase-js';
import { expect, type Page } from '@playwright/test';
import { usernameToEmail } from '../src/lib/users/manage';
import { emptyTossup } from '../src/lib/model/factories';

export const ALICE = { username: 'e2e_alice', name: 'E2E Alice', password: 'e2e-alice-pass-1' };
export const BOB = { username: 'e2e_bob', name: 'E2E Bob', password: 'e2e-bob-pass-1' };

export const admin = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** A supabase client signed in as a test user (for driving the DB like that user would). */
export async function clientAs(u: typeof ALICE) {
  const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email: usernameToEmail(u.username), password: u.password });
  if (error) throw error;
  return c;
}

export async function login(page: Page, u: typeof ALICE) {
  await page.goto('/login');
  await page.getByLabel('Username').fill(u.username);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Packets' })).toBeVisible();
}

/** A fresh packet with one empty tossup; returns ids. */
export async function seedPacket(name: string) {
  const a = admin();
  const { data: p, error } = await a.from('packets').insert({ name, header: [name] }).select('id').single();
  if (error) throw error;
  const { data: i, error: e2 } = await a.from('packet_items')
    .insert({ packet_id: p.id, kind: 'tossup', section: 'tossups', position: 1, content: emptyTossup(ALICE.name) }).select('id').single();
  if (e2) throw e2;
  return { packetId: p.id as string, itemId: i.id as string };
}
