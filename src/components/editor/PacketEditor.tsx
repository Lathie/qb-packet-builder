'use client';
import { useCallback, useState } from 'react';
import Link from 'next/link';
import { addItem, usePacket } from '@/lib/data/usePacket';
import { useNow } from '@/lib/hooks/useNow';
import { emptyBonus, emptyNote, emptyTossup } from '@/lib/model/factories';
import type { PacketItem, Section } from '@/lib/model/types';
import { itemNumbers } from '@/lib/render/layout';
import { itemKey, lockHolder, packetKey } from '@/lib/locks/lockState';
import { FormattingProvider } from '@/components/RichTextField';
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
