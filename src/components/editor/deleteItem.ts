'use client';
import { supabaseBrowser } from '@/lib/supabase/browser';
import type { UseLock } from '@/lib/locks/useLock';

type DeleteSession = { lock: Pick<UseLock, 'status' | 'release'>; activate(): Promise<boolean> };

/**
 * Delete an item. Takes its lock first (refused if someone else is editing). Returns an error message or null.
 * The lock goes back through the hook, so its state stays true; a failed delete keeps a lock you were already editing with.
 */
export async function deleteItem(id: string, s: DeleteSession): Promise<string | null> {
  const wasEditing = s.lock.status === 'held';
  if (!(await s.activate())) return 'Someone else is editing this, so it can’t be deleted right now.';
  const { data, error } = await supabaseBrowser().from('packet_items').delete().eq('id', id).select('id');
  const deleted = !error && !!data?.length;
  if (deleted || !wasEditing) await s.lock.release();
  if (error) return error.message;
  if (!deleted) return 'Couldn’t delete: someone else took over this question.';
  return null;
}
