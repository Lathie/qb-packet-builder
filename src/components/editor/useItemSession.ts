'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { useAutosave, type FlushResult, type SaveResult, type SaveState } from '@/lib/data/useAutosave';
import { useLock, type UseLock } from '@/lib/locks/useLock';
import { itemKey } from '@/lib/locks/lockState';
import type { PacketItem } from '@/lib/model/types';

async function saveContent(id: string, content: unknown): Promise<SaveResult> {
  const { data, error } = await supabaseBrowser().from('packet_items').update({ content }).eq('id', id).select('id');
  if (error) return 'error';
  return data && data.length > 0 ? 'ok' : 'denied'; // 0 rows = row-level security said no = lock lost
}

export type ItemSession<C> = {
  draft: C;
  editable: boolean;
  lock: UseLock;
  saveState: SaveState;
  lockLost: boolean;
  /** Field focus / pointer-down: take the lock. */
  activate(): Promise<boolean>;
  change(next: C | ((c: C) => C)): void;
  done(): Promise<void>;
};

/**
 * Local draft of one item + its lock + autosave. While you hold the lock you edit the draft;
 * otherwise the draft follows the server copy (so you see others' edits live).
 */
export function useItemSession<C>(item: PacketItem & { content: C }): ItemSession<C> {
  const [draft, setDraft] = useState<C>(item.content);
  // Each user edit is a new snapshot object; autosave saves (and retries) exactly that snapshot.
  const [edit, setEdit] = useState<{ content: C } | null>(null);
  const draftRef = useRef(draft);
  const flushRef = useRef<() => Promise<FlushResult>>(async () => 'none');

  // Release only once the latest edit is saved ('denied' means the lock is gone anyway).
  // On taking the lock, start from the latest saved copy: realtime may still be catching up after a reconnect.
  const lock = useLock(itemKey(item.id), item.packetId, {
    beforeRelease: async () => (await flushRef.current()) !== 'error',
    afterAcquire: async () => {
      const { data } = await supabaseBrowser().from('packet_items').select('content').eq('id', item.id).maybeSingle();
      if (!data) return;
      draftRef.current = data.content as C;
      setDraft(data.content as C);
    },
  });
  const holding = lock.status === 'held';

  const autosave = useAutosave(edit, (e) => (e ? saveContent(item.id, e.content) : Promise.resolve('ok' as const)));
  useEffect(() => { flushRef.current = autosave.flush; }, [autosave.flush]);

  const lockLost = lock.status === 'lost' || autosave.state === 'lock-lost';
  const editable = holding && !lockLost;

  // Follow the server while not editing — but never over unsaved or lost work.
  const unsaved = autosave.state !== 'saved';
  useEffect(() => {
    if (lock.status === 'held' || lockLost || unsaved) return;
    draftRef.current = item.content;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mirror server copy
    setDraft(item.content);
  }, [item.content, lock.status, lockLost, unsaved]);

  const change = useCallback((next: C | ((c: C) => C)) => {
    if (!editable) return;
    const value = typeof next === 'function' ? (next as (c: C) => C)(draftRef.current) : next;
    draftRef.current = value;
    setDraft(value);
    setEdit({ content: value });
    lock.touch();
  }, [editable, lock]);

  const activate = useCallback(async () => {
    if (lockLost) return false;
    return lock.acquire();
  }, [lock, lockLost]);

  const done = useCallback(async () => {
    await lock.release();
  }, [lock]);

  return { draft, editable, lock, saveState: autosave.state, lockLost, activate, change, done };
}
