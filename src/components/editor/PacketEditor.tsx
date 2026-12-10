'use client';
import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import { addItem, usePacket } from '@/lib/data/usePacket';
import { useNow } from '@/lib/hooks/useNow';
import { emptyBonus, emptyNote, emptyTossup } from '@/lib/model/factories';
import type { PacketItem, Section } from '@/lib/model/types';
import { itemNumbers } from '@/lib/render/layout';
import { itemKey, lockHolder, packetKey } from '@/lib/locks/lockState';
import { FormattingProvider } from '@/components/RichTextField';
import { useLock } from '@/lib/locks/useLock';
import { applyMove, computeMove, persistMove } from '@/lib/data/reorder';
import { ItemList } from './ItemList';
import { TossupEditor } from './TossupEditor';
import { BonusEditor } from './BonusEditor';
import { NoteEditor } from './NoteEditor';
import { HeaderEditor } from './HeaderEditor';

export type MeLite = { id: string; displayName: string };

export function PacketEditor({ packetId, me }: { packetId: string; me: MeLite }) {
  const data = usePacket(packetId);
  const now = useNow();
  const [selectedId, setSelectedId] = useState<string | 'header' | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The selected item's unsaved local content, for the live preview.
  const [draft, setDraft] = useState<{ id: string; content: unknown } | null>(null);
  const onDraft = useCallback((id: string, content: unknown) => setDraft({ id, content }), []);
  const packetLock = useLock(packetKey(packetId), packetId);
  // If I already hold the packet lock (header editor open), a drag must not release it afterwards.
  const keepPacketLock = useRef(false);

  if (data.loading) return <p className="p-6 text-ink-soft">Loading packet…</p>;
  if (!data.packet) return <p className="p-6">{data.error} <Link className="underline" href="/">Back to packets</Link></p>;

  async function onAdd(kind: PacketItem['kind'], section: Section) {
    setError(null);
    const content = kind === 'tossup' ? emptyTossup(me.displayName) : kind === 'bonus' ? emptyBonus(me.displayName) : emptyNote();
    try {
      setSelectedId(await addItem(packetId, kind, section, content));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function onDragStart(): Promise<boolean> {
    keepPacketLock.current = selectedId === 'header' && lockHolder(data.locks, packetKey(packetId), Date.now()) === me.id;
    if (keepPacketLock.current) return true;
    const ok = await packetLock.acquire();
    if (!ok) setError('Someone else is rearranging this packet right now.');
    return ok;
  }

  async function onMove(activeId: string, overId: string | null) {
    const moves = overId ? computeMove(data.items, activeId, overId) : null;
    try {
      if (!moves) {
        if (overId && overId !== activeId) setError('Tossups stay in the Tossups section and bonuses in Bonuses. Notes can go in either.');
        return;
      }
      setError(null);
      data.setItems((items) => applyMove(items, moves));
      await persistMove(packetId, moves);
    } catch (e) {
      setError(`Couldn’t move it: ${(e as Error).message}`);
    } finally {
      if (!keepPacketLock.current) await packetLock.release();
    }
  }

  const selected = data.items.find((i) => i.id === selectedId) ?? null;
  const nums = itemNumbers(data.items);
  const nameOf = (userId: string | null) => (userId && userId !== me.id ? data.profiles.get(userId)?.displayName ?? 'Someone' : null);
  const otherHolder = (key: string) => nameOf(lockHolder(data.locks, key, now));

  function editorFor(item: PacketItem) {
    const common = { number: nums.get(item.id) ?? 0, otherHolderName: otherHolder(itemKey(item.id)), onDeleted: () => setSelectedId(null) };
    switch (item.kind) {
      case 'tossup': return <TossupEditor key={item.id} item={item} {...common} onDraft={onDraft} />;
      case 'bonus': return <BonusEditor key={item.id} item={item} {...common} onDraft={onDraft} />;
      case 'note': return <NoteEditor key={item.id} item={item} otherHolderName={common.otherHolderName} onDeleted={common.onDeleted} onDraft={onDraft} />;
    }
  }

  return (
    <FormattingProvider>
    <div className="flex-1 min-h-0 grid grid-cols-[300px_1fr] xl:grid-cols-[300px_minmax(0,1fr)_minmax(0,1fr)]">
      <ItemList
        packet={data.packet} items={data.items} locks={data.locks} profiles={data.profiles}
        meId={me.id} now={now} selectedId={selectedId} onSelect={setSelectedId} onAdd={onAdd} onExport={() => {}}
        onDragStart={onDragStart} onMove={onMove}
        onDragCancel={() => { if (!keepPacketLock.current) void packetLock.release(); }}
      />
      <section aria-label="Editor" className="min-h-0 overflow-y-auto p-5">
        {error && <p role="alert" className="text-buzz mb-3">{error}</p>}
        {data.error && <p role="alert" className="text-buzz mb-3">{data.error}</p>}
        {selectedId === 'header' ? <HeaderEditor packet={data.packet} otherHolderName={otherHolder(packetKey(packetId))} />
          : selected ? editorFor(selected) : <p className="text-ink-soft">Pick a question on the left, or add one.</p>}
      </section>
      <aside aria-label="Preview" className="hidden xl:block min-h-0 overflow-y-auto bg-desk p-5 border-l border-rule" />
    </div>
    </FormattingProvider>
  );
}
