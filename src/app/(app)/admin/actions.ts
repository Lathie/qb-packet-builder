'use server';
import { getMe } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import {
  createUser, listUsers, normalizeUsername, removeUser, resetPassword, setAdmin, setDisplayName, type UserRow,
} from '@/lib/users/manage';

/** Every admin action calls this first; hiding the link is not the protection. */
export async function requireAdmin(): Promise<{ userId: string; username: string }> {
  const me = await getMe();
  if (!me || !me.isAdmin) throw new Error('Not authorized');
  return { userId: me.id, username: me.username };
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export async function adminListUsers(): Promise<UserRow[]> {
  await requireAdmin();
  return listUsers(supabaseAdmin());
}

export async function adminAddUser(username: string, displayName: string, password?: string): Promise<{ username: string; password: string } | { error: string }> {
  await requireAdmin();
  try {
    const res = await createUser(supabaseAdmin(), { username, displayName, password: password || undefined });
    return { username: res.user.username, password: res.password };
  } catch (e) {
    const m = message(e);
    return { error: /already been registered|duplicate/i.test(m) ? `“${normalizeUsername(username)}” is already taken.` : m };
  }
}

export async function adminResetPassword(username: string, password?: string): Promise<{ password: string } | { error: string }> {
  await requireAdmin();
  try {
    return { password: await resetPassword(supabaseAdmin(), username, password || undefined) };
  } catch (e) {
    return { error: message(e) };
  }
}

export async function adminSetDisplayName(username: string, displayName: string): Promise<{ error?: string }> {
  await requireAdmin();
  try {
    await setDisplayName(supabaseAdmin(), username, displayName);
    return {};
  } catch (e) {
    return { error: message(e) };
  }
}

export async function adminSetAdmin(username: string, isAdmin: boolean): Promise<{ error?: string }> {
  const me = await requireAdmin();
  if (!isAdmin && normalizeUsername(username) === me.username) return { error: 'You can’t remove your own admin access.' };
  try {
    await setAdmin(supabaseAdmin(), username, isAdmin);
    return {};
  } catch (e) {
    return { error: message(e) };
  }
}

export async function adminRemoveUser(username: string): Promise<{ error?: string }> {
  const me = await requireAdmin();
  if (normalizeUsername(username) === me.username) return { error: 'You can’t remove yourself.' };
  try {
    await removeUser(supabaseAdmin(), username);
    return {};
  } catch (e) {
    return { error: message(e) };
  }
}
