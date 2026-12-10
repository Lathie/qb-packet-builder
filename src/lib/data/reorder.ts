import type { PacketItem, Section } from '@/lib/model/types';
import { supabaseBrowser } from '@/lib/supabase/browser';

export type Move = { section: Section; ids: string[] };

const DROP_PREFIX = 'section:';
/** Droppable id for a whole section (used to drop into an empty section or at its end). */
export const sectionDropId = (s: Section) => `${DROP_PREFIX}${s}`;

function sectionIds(items: PacketItem[], s: Section): string[] {
  return items.filter((i) => i.section === s).sort((a, b) => a.position - b.position).map((i) => i.id);
}

/**
 * The section(s) to rewrite after dropping `activeId` on `overId` (an item id or a section drop id),
 * or null if the move isn't allowed (tossups stay in Tossups, bonuses in Bonuses; notes go anywhere).
 */
export function computeMove(items: PacketItem[], activeId: string, overId: string): Move[] | null {
  if (activeId === overId) return null;
  const active = items.find((i) => i.id === activeId);
  if (!active) return null;
  let target: Section;
  let overItem: PacketItem | undefined;
  if (overId.startsWith(DROP_PREFIX)) {
    target = overId.slice(DROP_PREFIX.length) as Section;
  } else {
    overItem = items.find((i) => i.id === overId);
    if (!overItem) return null;
    target = overItem.section;
  }
  if ((active.kind === 'tossup' && target !== 'tossups') || (active.kind === 'bonus' && target !== 'bonuses')) return null;

  if (target === active.section) {
    const ids = sectionIds(items, target);
    const from = ids.indexOf(activeId);
    const to = overItem ? ids.indexOf(overItem.id) : ids.length - 1;
    if (from === to) return null;
    ids.splice(from, 1);
    ids.splice(to, 0, activeId);
    return [{ section: target, ids }];
  }

  const oldIds = sectionIds(items, active.section).filter((id) => id !== activeId);
  const newIds = sectionIds(items, target);
  const at = overItem ? newIds.indexOf(overItem.id) : newIds.length;
  newIds.splice(at, 0, activeId);
  return [{ section: active.section, ids: oldIds }, { section: target, ids: newIds }];
}

/** Apply a move locally (optimistic), renumbering positions 1..n per rewritten section. */
export function applyMove(items: PacketItem[], moves: Move[]): PacketItem[] {
  const pos = new Map<string, { section: Section; position: number }>();
  for (const m of moves) m.ids.forEach((id, i) => pos.set(id, { section: m.section, position: i + 1 }));
  return items.map((it) => {
    const p = pos.get(it.id);
    return p ? ({ ...it, ...p } as PacketItem) : it;
  });
}

export async function persistMove(packetId: string, moves: Move[]): Promise<void> {
  const sb = supabaseBrowser();
  // Target section last, so a note leaving a section is renumbered out of it before it lands.
  for (const m of moves) {
    const { error } = await sb.rpc('reorder_section', { p_packet: packetId, p_section: m.section, p_ids: m.ids });
    if (error) throw new Error(error.message);
  }
}

/**
 * Apply a move locally, persist it, and if persisting fails put the moved items' sections and
 * positions back (leaving any other changes that arrived meanwhile). Rethrows the error.
 */
export async function moveOptimistically(
  before: PacketItem[],
  moves: Move[],
  setItems: (fn: (items: PacketItem[]) => PacketItem[]) => void,
  persist: (moves: Move[]) => Promise<void>,
): Promise<void> {
  const prev = new Map(before.map((i) => [i.id, { section: i.section, position: i.position }]));
  setItems((items) => applyMove(items, moves));
  try {
    await persist(moves);
  } catch (e) {
    setItems((items) => items.map((i) => {
      const p = prev.get(i.id);
      return p ? ({ ...i, ...p } as PacketItem) : i;
    }));
    throw e;
  }
}
