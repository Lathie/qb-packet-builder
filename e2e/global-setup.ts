import { admin, ALICE, BOB } from './support';
import { createUser, listUsers, removeUser } from '../src/lib/users/manage';

export default async function globalSetup() {
  try { process.loadEnvFile('.env.local'); } catch { /* ignore */ }
  const a = admin();
  const existing = new Set((await listUsers(a)).map((u) => u.username));
  for (const u of [ALICE, BOB]) {
    if (existing.has(u.username)) await removeUser(a, u.username);
    await createUser(a, { username: u.username, displayName: u.name, password: u.password });
  }
  await a.from('packets').delete().like('name', 'E2E %');
}
