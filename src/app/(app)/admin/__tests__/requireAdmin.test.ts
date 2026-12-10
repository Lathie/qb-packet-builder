import { beforeEach, describe, expect, test, vi } from 'vitest';

const getMe = vi.fn();
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({ getMe: () => getMe() }));
vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => { throw new Error('admin client should not be used'); } }));

import { adminRemoveUser, adminSetAdmin, requireAdmin } from '../actions';

const alice = { id: 'a', username: 'alice', displayName: 'Alice', isAdmin: true };

describe('requireAdmin', () => {
  beforeEach(() => getMe.mockReset());

  test('throws with no session', async () => {
    getMe.mockResolvedValue(null);
    await expect(requireAdmin()).rejects.toThrow('Not authorized');
  });

  test('throws for a non-admin', async () => {
    getMe.mockResolvedValue({ ...alice, isAdmin: false });
    await expect(requireAdmin()).rejects.toThrow('Not authorized');
  });

  test('resolves for an admin', async () => {
    getMe.mockResolvedValue(alice);
    await expect(requireAdmin()).resolves.toEqual({ userId: 'a', username: 'alice' });
  });

  test('cannot remove own admin access', async () => {
    getMe.mockResolvedValue(alice);
    await expect(adminSetAdmin('Alice', false)).resolves.toEqual({ error: 'You can’t remove your own admin access.' });
  });

  test('cannot remove yourself', async () => {
    getMe.mockResolvedValue(alice);
    await expect(adminRemoveUser('alice')).resolves.toEqual({ error: 'You can’t remove yourself.' });
  });

  test('non-admin actions are refused', async () => {
    getMe.mockResolvedValue({ ...alice, isAdmin: false });
    await expect(adminRemoveUser('bob')).rejects.toThrow('Not authorized');
  });
});
