import { expect, test } from 'vitest';
import type { Clue } from '@/lib/model/types';
import { renumberInOrder, sortClues } from '@/lib/render/clues';
import { emptyDoc } from '@/lib/render/richtext';

const c = (id: string, difficulty: number): Clue => ({ id, difficulty, text: emptyDoc() });

test('sorts ascending, 0 first', () => {
  expect(sortClues([c('a', 3), c('b', 0), c('c', 1.5)]).map((x) => x.difficulty)).toEqual([0, 1.5, 3]);
});

test('ties keep entry order', () => {
  expect(sortClues([c('a', 2), c('b', 1), c('c', 2)]).map((x) => x.id)).toEqual(['b', 'a', 'c']);
});

test('does not mutate input', () => {
  const input = [c('a', 3), c('b', 0)];
  sortClues(input);
  expect(input.map((x) => x.id)).toEqual(['a', 'b']);
});

test('renumberInOrder renumbers from zero', () => {
  const out = renumberInOrder([c('a', 0), c('b', 4), c('c', 9)], ['c', 'a', 'b']);
  expect(out.map((x) => [x.id, x.difficulty])).toEqual([['c', 0], ['a', 1], ['b', 2]]);
});
