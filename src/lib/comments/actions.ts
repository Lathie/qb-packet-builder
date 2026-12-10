'use client';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { myUserId } from '@/lib/data/packets';
import type { Anchor, Comment } from './model';

const MAX = 4000;

/** Trimmed comment text, or null if it's empty or too long to post. */
export function cleanBody(s: string): string | null {
  const t = s.trim();
  return t && t.length <= MAX ? t : null;
}

function must(body: string): string {
  const b = cleanBody(body);
  if (!b) throw new Error(`Comments must be 1–${MAX} characters.`);
  return b;
}

export async function addComment(c: { packetId: string; itemId: string; anchor: Anchor; quote: string; body: string }): Promise<void> {
  const { error } = await supabaseBrowser().from('comments').insert({
    packet_id: c.packetId, item_id: c.itemId, anchor_kind: c.anchor.kind, anchor_id: c.anchor.id,
    quote: c.quote, body: must(c.body), author_id: await myUserId(),
  });
  if (error) throw new Error(error.message);
}

export async function replyTo(root: Comment, body: string): Promise<void> {
  const { error } = await supabaseBrowser().from('comments').insert({
    packet_id: root.packetId, item_id: root.itemId, parent_id: root.id,
    anchor_kind: root.anchor.kind, anchor_id: root.anchor.id, body: must(body), author_id: await myUserId(),
  });
  if (error) throw new Error(error.message);
}

export async function editComment(id: string, body: string): Promise<void> {
  const { data, error } = await supabaseBrowser().from('comments')
    .update({ body: must(body), edited_at: new Date().toISOString() }).eq('id', id).select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('You can only edit your own comments.');
}

export async function deleteComment(id: string): Promise<void> {
  const { data, error } = await supabaseBrowser().from('comments').delete().eq('id', id).select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('Comments with replies can’t be deleted — resolve it instead.');
}

export async function setResolved(id: string, resolved: boolean): Promise<void> {
  const { error } = await supabaseBrowser().rpc('set_comment_resolved', { p_id: id, p_resolved: resolved });
  if (error) throw new Error(error.message);
}
