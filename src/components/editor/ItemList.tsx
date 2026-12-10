'use client';
import { useState } from 'react';
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, pointerWithin, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Packet, PacketItem, Section } from '@/lib/model/types';
import type { LockRow, Profiles } from '@/lib/data/usePacket';
import { sectionDropId } from '@/lib/data/reorder';
import { itemNumbers, orderedItems } from '@/lib/render/layout';
import { itemLabel } from '@/lib/render/labels';
import { itemKey, lockHolder, packetKey } from '@/lib/locks/lockState';
import { LockBadge } from './LockBadge';

/** Prefer the row under the pointer, then the section under the pointer, then the nearest row. */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const rows = hits.filter((c) => !String(c.id).startsWith('section:'));
  if (rows.length) return rows;
  if (hits.length) return hits;
  return closestCenter(args);
};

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
  /** Take the packet lock before a drag; false cancels it. */
  onDragStart(): Promise<boolean>;
  onMove(activeId: string, overId: string | null): void;
  onDragCancel(): void;
  /** itemId → open comment threads. */
  openComments?: Map<string, number>;
};

export function ItemList(props: ItemListProps) {
  const { packet, items, locks, profiles, meId, now, selectedId, onSelect, onAdd, onExport, onDragStart, onMove, onDragCancel, openComments } = props;
  const nums = itemNumbers(items);
  const ordered = orderedItems(items);
  const nameOf = (userId: string) => profiles.get(userId)?.displayName ?? 'Someone';
  const [dragging, setDragging] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const packetHolder = lockHolder(locks, packetKey(packet.id), now);
  const rearranger = packetHolder && packetHolder !== meId ? nameOf(packetHolder) : null;

  const holderBadge = (key: string) => {
    const holder = lockHolder(locks, key, now);
    return holder && holder !== meId ? <LockBadge name={nameOf(holder)} /> : null;
  };

  async function handleDragStart(e: DragStartEvent) {
    setDragging(String(e.active.id));
    if (!(await onDragStart())) setDragging(null);
  }
  function handleDragEnd(e: DragEndEvent) {
    const wasDragging = dragging;
    setDragging(null);
    if (!wasDragging) return; // lock was refused
    onMove(String(e.active.id), e.over ? String(e.over.id) : null);
  }

  const section = (s: Section, title: string) => {
    const list = ordered.filter((i) => i.section === s);
    return (
      <SectionDrop key={s} section={s} title={title} empty={list.length === 0}>
        <SortableContext items={list.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ul>
            {list.map((item) => (
              <SortableRow key={item.id} item={item} disabled={!!rearranger} disabledReason={rearranger ? `${rearranger} is rearranging this packet` : undefined}
                label={itemLabel(item, nums.get(item.id) ?? 0)} selected={selectedId === item.id}
                badge={holderBadge(itemKey(item.id))} comments={openComments?.get(item.id) ?? 0} onSelect={() => onSelect(item.id)} />
            ))}
          </ul>
        </SortableContext>
        <div className="flex gap-1 px-2 pt-1">
          <button className="btn btn-quiet text-[13px]" onClick={() => onAdd(s === 'tossups' ? 'tossup' : 'bonus', s)}>+ {s === 'tossups' ? 'Tossup' : 'Bonus'}</button>
          <button className="btn btn-quiet text-[13px]" onClick={() => onAdd('note', s)}>+ Note</button>
        </div>
      </SectionDrop>
    );
  };

  const draggingItem = dragging ? items.find((i) => i.id === dragging) : null;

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
            {rearranger && <LockBadge name={rearranger} />}
          </span>
          <span className="block text-xs text-ink-faint mt-0.5">Header and packet settings</span>
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">
        <DndContext sensors={sensors} collisionDetection={collision} onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={() => { const was = dragging; setDragging(null); if (was) onDragCancel(); }}>
          {section('tossups', 'Tossups')}
          {section('bonuses', 'Bonuses')}
          <DragOverlay>
            {draggingItem ? (
              <div className="px-3 py-2 bg-paper border border-rule rounded-md shadow-lg qb-text text-[15px]">
                {itemLabel(draggingItem, nums.get(draggingItem.id) ?? 0)}
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>
      <div className="p-3 border-t border-rule">
        <button className="btn btn-primary w-full justify-center" onClick={onExport}>Export PDF</button>
      </div>
    </nav>
  );
}

function SectionDrop({ section, title, empty, children }: { section: Section; title: string; empty: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: sectionDropId(section) });
  return (
    <section aria-label={title} ref={setNodeRef} className={`mb-3 ${isOver ? 'bg-signal-soft/50' : ''}`}>
      <h3 className="px-3 pt-3 pb-1 text-sm font-bold text-ink-soft">{title}</h3>
      {empty && <p className="px-3 py-1 text-sm text-ink-faint">None yet.</p>}
      {children}
    </section>
  );
}

function SortableRow({ item, label, selected, badge, comments, onSelect, disabled, disabledReason }: {
  item: PacketItem; label: string; selected: boolean; badge: React.ReactNode; comments: number; onSelect(): void; disabled: boolean; disabledReason?: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`flex items-stretch ${isDragging ? 'opacity-40' : ''}`}>
      <button type="button" {...attributes} {...listeners} disabled={disabled}
        aria-label={`Drag ${label} to reorder`} title={disabledReason ?? 'Drag to reorder'}
        className="w-6 shrink-0 cursor-grab text-ink-faint hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 select-none text-center">⋮⋮</button>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
        className={`flex-1 min-w-0 text-left flex items-center justify-between gap-2 pr-3 py-2 border-l-[3px] pl-2 ${
          selected ? 'bg-signal-soft border-signal' : 'border-transparent hover:bg-paper'
        } ${badge ? 'text-ink-soft' : ''} ${item.kind === 'note' ? 'italic text-ink-soft' : ''}`}
      >
        <span className="truncate qb-text text-[15px]">{label}</span>
        <span className="flex items-center gap-1.5 shrink-0">
          {comments > 0 && (
            <span className="rounded-full bg-signal text-white text-[11px] font-bold px-1.5 not-italic" title={`${comments} open comment${comments === 1 ? '' : 's'}`}>
              {comments}<span className="sr-only"> open comments</span>
            </span>
          )}
          {badge}
        </span>
      </button>
    </li>
  );
}
