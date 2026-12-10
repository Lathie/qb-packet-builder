'use client';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { itemKey } from '@/lib/locks/lockState';

/** Delete an item. Takes its lock first (refused if someone else is editing). Returns an error message or null. */
export async function deleteItem(id: string, acquire: () => Promise<boolean>): Promise<string | null> {
  if (!(await acquire())) return 'Someone else is editing this, so it can’t be deleted right now.';
  const sb = supabaseBrowser();
  const { data, error } = await sb.from('packet_items').delete().eq('id', id).select('id');
  await sb.rpc('release_lock', { p_key: itemKey(id) });
  if (error) return error.message;
  if (!data?.length) return 'Couldn’t delete: someone else took over this question.';
  return null;
}
