import type { SupabaseClient } from '@supabase/supabase-js';

/** Shared by the local CLI (scripts/users.ts) and the admin panel. Needs a service-role client. */

const EMAIL_DOMAIN = 'qb.invalid';
const PASSWORD_CHARS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

export type UserRow = { id: string; username: string; displayName: string; isAdmin: boolean; lastSignInAt: string | null };

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function usernameToEmail(username: string): string {
  return `${normalizeUsername(username)}@${EMAIL_DOMAIN}`;
}

export function validateUsername(username: string): string | null {
  return /^[a-z0-9_.-]{2,32}$/.test(normalizeUsername(username))
    ? null
    : 'Usernames are 2–32 characters: letters, numbers, _ . or -';
}

export function generatePassword(): string {
  const bytes = crypto.getRandomValues(new Uint32Array(14));
  return Array.from(bytes, (b) => PASSWORD_CHARS[b % PASSWORD_CHARS.length]).join('');
}

async function userId(admin: SupabaseClient, username: string): Promise<string> {
  const { data, error } = await admin.from('profiles').select('id').eq('username', normalizeUsername(username)).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error(`No user named “${normalizeUsername(username)}”.`);
  return data.id as string;
}

export async function createUser(
  admin: SupabaseClient,
  u: { username: string; displayName: string; password?: string; isAdmin?: boolean },
): Promise<{ user: UserRow; password: string }> {
  const invalid = validateUsername(u.username);
  if (invalid) throw new Error(invalid);
  const displayName = u.displayName.trim();
  if (!displayName) throw new Error('A display name is required.');
  const username = normalizeUsername(u.username);
  const password = u.password || generatePassword();
  if (password.length < 8) throw new Error('Passwords must be at least 8 characters.');

  const { data, error } = await admin.auth.admin.createUser({
    email: usernameToEmail(username),
    password,
    email_confirm: true,
    user_metadata: { username },
  });
  if (error || !data.user) throw new Error(error?.message ?? 'Could not create user.');
  const id = data.user.id;
  const isAdmin = !!u.isAdmin;

  const { error: profileError } = await admin.from('profiles').insert({ id, username, display_name: displayName, is_admin: isAdmin });
  if (profileError) {
    await admin.auth.admin.deleteUser(id);
    throw new Error(profileError.message);
  }
  return { user: { id, username, displayName, isAdmin, lastSignInAt: null }, password };
}

export async function resetPassword(admin: SupabaseClient, username: string, password?: string): Promise<string> {
  const pw = password || generatePassword();
  if (pw.length < 8) throw new Error('Passwords must be at least 8 characters.');
  const { error } = await admin.auth.admin.updateUserById(await userId(admin, username), { password: pw });
  if (error) throw new Error(error.message);
  return pw;
}

export async function removeUser(admin: SupabaseClient, username: string): Promise<void> {
  const { error } = await admin.auth.admin.deleteUser(await userId(admin, username));
  if (error) throw new Error(error.message);
}

export async function listUsers(admin: SupabaseClient): Promise<UserRow[]> {
  const { data: profiles, error } = await admin.from('profiles').select('id, username, display_name, is_admin').order('username');
  if (error) throw new Error(error.message);
  const { data: auth, error: authError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (authError) throw new Error(authError.message);
  const lastSignIn = new Map(auth.users.map((u) => [u.id, u.last_sign_in_at ?? null]));
  return (profiles ?? []).map((p) => ({
    id: p.id, username: p.username, displayName: p.display_name, isAdmin: p.is_admin, lastSignInAt: lastSignIn.get(p.id) ?? null,
  }));
}

export async function setAdmin(admin: SupabaseClient, username: string, isAdmin: boolean): Promise<void> {
  const { error } = await admin.from('profiles').update({ is_admin: isAdmin }).eq('id', await userId(admin, username));
  if (error) throw new Error(error.message);
}

export async function setDisplayName(admin: SupabaseClient, username: string, displayName: string): Promise<void> {
  const name = displayName.trim();
  if (!name) throw new Error('A display name is required.');
  const { error } = await admin.from('profiles').update({ display_name: name }).eq('id', await userId(admin, username));
  if (error) throw new Error(error.message);
}
