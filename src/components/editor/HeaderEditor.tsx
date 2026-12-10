'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { useAutosave, type FlushResult, type SaveResult } from '@/lib/data/useAutosave';
import type { PacketLock } from '@/lib/locks/usePacketLock';
import type { Packet } from '@/lib/model/types';
import { LockBadge } from './LockBadge';
import { SaveStatus } from './ItemFrame';

type Draft = { header: string[]; showBonusDifficulty: boolean };

async function savePacket(id: string, d: Draft): Promise<SaveResult> {
  const { data, error } = await supabaseBrowser().from('packets')
    .update({ header: d.header, show_bonus_difficulty: d.showBonusDifficulty }).eq('id', id).select('id');
  if (error) return 'error';
  return data?.length ? 'ok' : 'denied';
}

/** Header lines and packet-wide print settings, under the packet lock. */
export function HeaderEditor({ packet, packetLock, otherHolderName }: { packet: Packet; packetLock: PacketLock; otherHolderName: string | null }) {
  const fromPacket = useCallback((): Draft => ({ header: packet.header, showBonusDifficulty: packet.showBonusDifficulty }), [packet]);
  const [draft, setDraft] = useState<Draft>(fromPacket);
  const draftRef = useRef(draft);
  const [edit, setEdit] = useState<Draft | null>(null);
  const flushRef = useRef<() => Promise<FlushResult>>(async () => 'none');
  const { lock, header } = packetLock;
  const autosave = useAutosave(edit, (e) => (e ? savePacket(packet.id, e) : Promise.resolve('ok' as const)));
  useEffect(() => { flushRef.current = autosave.flush; }, [autosave.flush]);

  // The packet lock lives in PacketEditor (dragging shares it); hand it our save and re-read, and let go when we close.
  useEffect(() => {
    const unregister = header.register({
      flush: async () => (await flushRef.current()) !== 'error',
      reload: async () => {
        const { data } = await supabaseBrowser().from('packets').select('header, show_bonus_difficulty').eq('id', packet.id).maybeSingle();
        if (!data) return;
        const d = { header: data.header as string[], showBonusDifficulty: data.show_bonus_difficulty as boolean };
        draftRef.current = d;
        setDraft(d);
      },
    });
    return () => { void header.release().finally(unregister); };
  }, [header, packet.id]);

  const lost = lock.status === 'lost' || autosave.state === 'lock-lost';
  const held = lock.status === 'held' && !lost;

  const unsaved = autosave.state !== 'saved';
  useEffect(() => {
    if (held || lost || unsaved) return;
    const d = fromPacket();
    draftRef.current = d;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mirror server copy
    setDraft(d);
  }, [fromPacket, held, lost, unsaved]);

  const change = (p: Partial<Draft>) => {
    if (!held) return;
    const d = { ...draftRef.current, ...p };
    draftRef.current = d;
    setDraft(d);
    setEdit(d);
    lock.touch();
  };

  return (
    <div className="mx-auto max-w-[760px]">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h2 className="text-lg font-bold mr-auto">Header and packet settings</h2>
        {otherHolderName && !held && <LockBadge name={otherHolderName} />}
        {held && <SaveStatus state={autosave.state} />}
        {held ? <button className="btn" onClick={() => { void header.release(); }}>Done</button>
          : !otherHolderName && !lost ? <button className="btn btn-primary" onClick={() => { void header.acquire(); }}>Start editing</button> : null}
      </div>
      {lost && <p role="alert" className="mb-4 rounded-md border border-buzz bg-buzz-soft p-3 text-sm"><b>Not saved — someone else has the packet settings now.</b></p>}
      {otherHolderName && !held && <p className="mb-4 text-sm text-ink-soft">{otherHolderName} is editing the header or rearranging the packet.</p>}

      <label className="field-label" htmlFor="header-lines">Header, one line per row (printed in bold at the top)</label>
      <textarea id="header-lines" rows={3} className="input qb-text font-bold mb-5" readOnly={!held}
        value={draft.header.join('\n')}
        onFocus={() => { if (!held && !otherHolderName) void header.acquire(); }}
        onChange={(e) => change({ header: e.target.value.split('\n') })} />

      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={draft.showBonusDifficulty} disabled={!held}
          onChange={(e) => change({ showBonusDifficulty: e.target.checked })} />
        <span>Show bonus part difficulty, as in <span className="qb-text">[10e]</span>, <span className="qb-text">[10m]</span>, <span className="qb-text">[10h]</span>
          <span className="block text-sm text-ink-soft">Off prints plain <span className="qb-text">[10]</span>.</span></span>
      </label>
    </div>
  );
}
