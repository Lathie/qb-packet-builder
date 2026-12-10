import { expect, test } from 'vitest';
import { applyChange } from '@/lib/data/usePacket';

type R = { id: string; v: number };
const list: R[] = [{ id: 'a', v: 1 }, { id: 'b', v: 1 }];

test('INSERT appends', () => {
  expect(applyChange(list, { eventType: 'INSERT', new: { id: 'c', v: 1 } })).toEqual([...list, { id: 'c', v: 1 }]);
});
test('UPDATE replaces by id', () => {
  expect(applyChange(list, { eventType: 'UPDATE', new: { id: 'b', v: 2 } })).toEqual([{ id: 'a', v: 1 }, { id: 'b', v: 2 }]);
});
test('DELETE removes by old.id', () => {
  expect(applyChange(list, { eventType: 'DELETE', old: { id: 'a' } })).toEqual([{ id: 'b', v: 1 }]);
});
test('DELETE of unknown id leaves list unchanged', () => {
  expect(applyChange(list, { eventType: 'DELETE', old: { id: 'zz' } })).toBe(list);
});
test('UPDATE of unknown id appends', () => {
  expect(applyChange(list, { eventType: 'UPDATE', new: { id: 'c', v: 3 } })).toEqual([...list, { id: 'c', v: 3 }]);
});
test('INSERT of an existing id replaces it (no duplicates)', () => {
  expect(applyChange(list, { eventType: 'INSERT', new: { id: 'a', v: 9 } })).toEqual([{ id: 'a', v: 9 }, { id: 'b', v: 1 }]);
});
