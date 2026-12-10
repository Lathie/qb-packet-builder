import { describe, expect, test, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createUser, generatePassword, usernameToEmail, validateUsername } from '@/lib/users/manage';

describe('usernames', () => {
  test('usernameToEmail lowercases', () => expect(usernameToEmail('Forrest')).toBe('forrest@qb.invalid'));
  test('usernameToEmail trims', () => expect(usernameToEmail('  bob ')).toBe('bob@qb.invalid'));
  test('valid username', () => expect(validateUsername('ok_name')).toBeNull());
  test('too short', () => expect(validateUsername('a')).toEqual(expect.any(String)));
  test('has space', () => expect(validateUsername('has space')).toEqual(expect.any(String)));
});

describe('generatePassword', () => {
  test('14 allowed chars and random', () => {
    const p = generatePassword();
    expect(p).toMatch(/^[abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789]{14}$/);
    expect(generatePassword()).not.toBe(p);
  });
});

describe('createUser', () => {
  function fakeAdmin(profileError: { message: string } | null) {
    const deleteUser = vi.fn().mockResolvedValue({ error: null });
    const insert = vi.fn().mockResolvedValue({ error: profileError });
    const client = {
      auth: { admin: {
        createUser: vi.fn().mockResolvedValue({ data: { user: { id: 'u1', last_sign_in_at: null } }, error: null }),
        deleteUser,
      } },
      from: vi.fn(() => ({ insert })),
    } as unknown as SupabaseClient;
    return { client, deleteUser, insert };
  }

  test('rolls back the auth user when the profile insert fails', async () => {
    const { client, deleteUser } = fakeAdmin({ message: 'duplicate key' });
    await expect(createUser(client, { username: 'bob', displayName: 'Bob' })).rejects.toThrow(/duplicate key/);
    expect(deleteUser).toHaveBeenCalledWith('u1');
  });

  test('returns the user and generated password', async () => {
    const { client, insert } = fakeAdmin(null);
    const { user, password } = await createUser(client, { username: 'Bob', displayName: 'Bob B' });
    expect(user).toEqual({ id: 'u1', username: 'bob', displayName: 'Bob B', isAdmin: false, lastSignInAt: null });
    expect(password).toHaveLength(14);
    expect(insert).toHaveBeenCalledWith({ id: 'u1', username: 'bob', display_name: 'Bob B', is_admin: false });
  });

  test('rejects an invalid username before calling Supabase', async () => {
    const { client } = fakeAdmin(null);
    await expect(createUser(client, { username: 'x', displayName: 'X' })).rejects.toThrow();
    expect(client.auth.admin.createUser).not.toHaveBeenCalled();
  });

  test('rejects a blank display name', async () => {
    const { client } = fakeAdmin(null);
    await expect(createUser(client, { username: 'xavier', displayName: '  ' })).rejects.toThrow(/display name/i);
  });
});
