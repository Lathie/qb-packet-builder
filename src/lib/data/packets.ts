'use client';
import { supabaseBrowser } from '@/lib/supabase/browser';

export async function myUserId(): Promise<string> {
  const { data } = await supabaseBrowser().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('You are signed out.');
  return id;
}

export async function createPacket(name: string): Promise<string> {
  const { data, error } = await supabaseBrowser().from('packets').insert({ name, header: [name] }).select('id').single();
  if (error) throw new Error(error.message);
  return data.id;
}

/** Runs fn while holding the packet lock; throws if someone else holds it. */
export async function withPacketLock<T>(packetId: string, fn: () => Promise<T>): Promise<T> {
  const sb = supabaseBrowser();
  const key = `packet:${packetId}`;
  const { data: holder, error } = await sb.rpc('acquire_lock', { p_key: key, p_packet: packetId });
  if (error) throw new Error(error.message);
  if (holder !== (await myUserId())) throw new Error('Someone else is editing this packet.');
  try {
    return await fn();
  } finally {
    await sb.rpc('release_lock', { p_key: key });
  }
}

export async function renamePacket(id: string, name: string): Promise<void> {
  await withPacketLock(id, async () => {
    const { error } = await supabaseBrowser().from('packets').update({ name }).eq('id', id);
    if (error) throw new Error(error.message);
  });
}

export async function deletePacket(id: string): Promise<void> {
  const { error } = await supabaseBrowser().rpc('delete_packet', { p_id: id });
  if (error) throw new Error(/packet in use/.test(error.message) ? 'Someone is editing this packet right now.' : error.message);
}
