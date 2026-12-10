'use client';
import type { Packet, PacketItem, Section } from '@/lib/model/types';
import type { LockRow, Profiles } from '@/lib/data/usePacket';
import { itemNumbers, orderedItems } from '@/lib/render/layout';
import { itemLabel } from '@/lib/render/labels';
import { itemKey, lockHolder, packetKey } from '@/lib/locks/lockState';
import { LockBadge } from './LockBadge';

export type ItemListProps = {
  packet: Packet;
  items: PacketItem[];
  locks: LockRow[];
  profiles: Profiles;
  meId: string;
  now: number;
  selectedId: string | 'header' | null;
  onSelect(id: string | 'header'): void;
  onAdd(kind: PacketItem['kind'], section: Section): void;
  onExport(): void;
  /** Rendered in place of each section's plain list (drag-and-drop, Task 15). */
  renderSection?: (section: Section, items: PacketItem[], row: (item: PacketItem) => React.ReactNode) => React.ReactNode;
};

export function ItemList(props: ItemListProps) {
  const { packet, items, locks, profiles, meId, now, selectedId, onSelect, onAdd, onExport, renderSection } = props;
  const nums = itemNumbers(items);
  const ordered = orderedItems(items);
  const nameOf = (userId: string) => profiles.get(userId)?.displayName ?? 'Someone';

  const holderBadge = (key: string) => {
    const holder = lockHolder(locks, key, now);
    return holder && holder !== meId ? <LockBadge name={nameOf(holder)} /> : null;
  };

  const row = (item: PacketItem) => {
    const selected = selectedId === item.id;
    const badge = holderBadge(itemKey(item.id));
    return (
      <button
        type="button"
        onClick={() => onSelect(item.id)}
        aria-current={selected ? 'true' : undefined}
        className={`w-full text-left flex items-center justify-between gap-2 px-3 py-2 border-l-[3px] ${
          selected ? 'bg-signal-soft border-signal' : 'border-transparent hover:bg-paper'
        } ${badge ? 'text-ink-soft' : ''} ${item.kind === 'note' ? 'italic text-ink-soft' : ''}`}
      >
        <span className="truncate qb-text text-[15px]">{itemLabel(item, nums.get(item.id) ?? 0)}</span>
        {badge}
      </button>
    );
  };

  const section = (s: Section, title: string) => {
    const list = ordered.filter((i) => i.section === s);
    return (
      <section aria-label={title} className="mb-3">
        <h3 className="px-3 pt-3 pb-1 text-sm font-bold text-ink-soft">{title}</h3>
        {list.length === 0 && <p className="px-3 py-1 text-sm text-ink-faint">None yet.</p>}
        {renderSection ? renderSection(s, list, row) : <ul>{list.map((i) => <li key={i.id}>{row(i)}</li>)}</ul>}
        <div className="flex gap-1 px-2 pt-1">
          <button className="btn btn-quiet text-[13px]" onClick={() => onAdd(s === 'tossups' ? 'tossup' : 'bonus', s)}>+ {s === 'tossups' ? 'Tossup' : 'Bonus'}</button>
          <button className="btn btn-quiet text-[13px]" onClick={() => onAdd('note', s)}>+ Note</button>
        </div>
      </section>
    );
  };

  const headerBadge = holderBadge(packetKey(packet.id));
  return (
    <nav aria-label="Packet contents" className="flex flex-col min-h-0 h-full bg-panel border-r border-rule">
      <div className="px-3 py-3 border-b border-rule">
        <button
          type="button"
          onClick={() => onSelect('header')}
          className={`w-full text-left rounded-md px-2 py-1.5 border-l-[3px] ${selectedId === 'header' ? 'bg-signal-soft border-signal' : 'border-transparent hover:bg-paper'}`}
        >
          <span className="flex items-center justify-between gap-2">
            <span className="qb-text font-bold text-[17px] leading-snug">
              {packet.header.filter((l) => l.trim()).map((l, i) => <span key={i} className="block">{l}</span>)}
              {packet.header.every((l) => !l.trim()) && <span className="text-ink-faint font-normal">No header</span>}
            </span>
            {headerBadge}
          </span>
          <span className="block text-xs text-ink-faint mt-0.5">Header and packet settings</span>
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">
        {section('tossups', 'Tossups')}
        {section('bonuses', 'Bonuses')}
      </div>
      <div className="p-3 border-t border-rule">
        <button className="btn btn-primary w-full justify-center" onClick={onExport}>Export PDF</button>
      </div>
    </nav>
  );
}
