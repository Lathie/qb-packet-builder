'use client';
import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { subscribeAuthed } from '@/lib/supabase/realtime';
import { applyChange } from '@/lib/data/usePacket';
import { commentFromRow, type Comment, type CommentRow } from './model';

/** All comments in a packet, kept live. */
export function useComments(packetId: string): { comments: Comment[]; error: string | null } {
  const [comments, setComments] = useState<Comment[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sb = supabaseBrowser();
    let cancelled = false;
    async function load() {
      const { data, error: e } = await sb.from('comments').select('*').eq('packet_id', packetId);
      if (cancelled) return;
      if (e) { setError(`Couldn’t load comments: ${e.message}`); return; }
      setError(null);
      setComments((data as CommentRow[]).map(commentFromRow));
    }
    const onChange = (p: { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; new: CommentRow; old: Partial<CommentRow> }) => {
      setComments((list) => (p.eventType === 'DELETE'
        ? applyChange(list, { eventType: 'DELETE', old: { id: p.old.id } })
        : applyChange(list, { eventType: p.eventType, new: commentFromRow(p.new) })));
    };
    const filter = `packet_id=eq.${packetId}`;
    const unsubscribe = subscribeAuthed(sb, `comments-${packetId}`, (ch) => ch
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comments', filter }, onChange as never)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'comments', filter }, onChange as never)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'comments' }, onChange as never),
    () => { void load(); });
    return () => { cancelled = true; unsubscribe(); };
  }, [packetId]);

  return { comments, error };
}
