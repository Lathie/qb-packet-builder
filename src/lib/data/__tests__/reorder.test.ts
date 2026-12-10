import { expect, test } from 'vitest';
import type { PacketItem, Section } from '@/lib/model/types';
import { applyMove, computeMove, moveOptimistically, sectionDropId } from '@/lib/data/reorder';
import { emptyBonus, emptyNote, emptyTossup } from '@/lib/model/factories';

function it(id: string, kind: PacketItem['kind'], section: Section, position: number): PacketItem {
  const base = { id, packetId: 'p', section, position, updatedAt: '', updatedBy: null };
  if (kind === 'tossup') return { ...base, kind, content: emptyTossup('') };
  if (kind === 'bonus') return { ...base, kind, content: emptyBonus('') };
  return { ...base, kind, content: emptyNote() };
}

const items = [
  it('t1', 'tossup', 'tossups', 1), it('t2', 'tossup', 'tossups', 2), it('t3', 'tossup', 'tossups', 3),
  it('n1', 'note', 'tossups', 4),
  it('b1', 'bonus', 'bonuses', 1), it('b2', 'bonus', 'bonuses', 2),
];

test('moving tossup 3 above tossup 1', () => {
  expect(computeMove(items, 't3', 't1')).toEqual([{ section: 'tossups', ids: ['t3', 't1', 't2', 'n1'] }]);
});

test('moving down within a section', () => {
  expect(computeMove(items, 't1', 't3')).toEqual([{ section: 'tossups', ids: ['t2', 't3', 't1', 'n1'] }]);
});

test('tossup onto a bonus is not allowed', () => expect(computeMove(items, 't1', 'b1')).toBeNull());
test('bonus into the tossups section is not allowed', () => expect(computeMove(items, 'b1', sectionDropId('tossups'))).toBeNull());

test('note from tossups into bonuses', () => {
  expect(computeMove(items, 'n1', 'b2')).toEqual([
    { section: 'tossups', ids: ['t1', 't2', 't3'] },
    { section: 'bonuses', ids: ['b1', 'n1', 'b2'] },
  ]);
});

test('note dropped on a section container goes to its end', () => {
  expect(computeMove(items, 'n1', sectionDropId('bonuses'))).toEqual([
    { section: 'tossups', ids: ['t1', 't2', 't3'] },
    { section: 'bonuses', ids: ['b1', 'b2', 'n1'] },
  ]);
});

test('drop on itself does nothing', () => expect(computeMove(items, 't2', 't2')).toBeNull());
test('unknown ids do nothing', () => expect(computeMove(items, 'zz', 't1')).toBeNull());

test('applyMove renumbers positions and sections locally', () => {
  const moves = computeMove(items, 'n1', 'b1')!;
  const out = applyMove(items, moves);
  const byId = Object.fromEntries(out.map((i) => [i.id, [i.section, i.position]]));
  expect(byId).toMatchObject({ t1: ['tossups', 1], t3: ['tossups', 3], n1: ['bonuses', 1], b1: ['bonuses', 2], b2: ['bonuses', 3] });
});

test('moveOptimistically rolls back positions when saving fails, keeping other updates', async () => {
  let current = items;
  const setItems = (fn: (i: PacketItem[]) => PacketItem[]) => { current = fn(current); };
  const moves = computeMove(items, 't3', 't1')!;
  const persist = async () => {
    // Someone else's edit lands while the save is in flight.
    current = current.map((i) => (i.id === 't2' ? { ...i, updatedAt: 'edited' } : i));
    throw new Error('network down');
  };
  await expect(moveOptimistically(items, moves, setItems, persist)).rejects.toThrow('network down');
  expect(current.filter((i) => i.section === 'tossups').sort((a, b) => a.position - b.position).map((i) => i.id)).toEqual(['t1', 't2', 't3', 'n1']);
  expect(current.find((i) => i.id === 't2')!.updatedAt).toBe('edited');
});

test('moveOptimistically keeps the new order when saving succeeds', async () => {
  let current = items;
  const setItems = (fn: (i: PacketItem[]) => PacketItem[]) => { current = fn(current); };
  await moveOptimistically(items, computeMove(items, 't3', 't1')!, setItems, async () => {});
  expect(current.filter((i) => i.section === 'tossups').sort((a, b) => a.position - b.position).map((i) => i.id)).toEqual(['t3', 't1', 't2', 'n1']);
});
