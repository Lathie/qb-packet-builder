import { expect, test } from 'vitest';
import { mergeRuns } from '@/lib/render/layout';

test('merges adjacent runs with the same style', () => {
  expect(mergeRuns([{ text: 'a', bold: true }, { text: ' ', bold: true }, { text: 'b', bold: true }])).toEqual([{ text: 'a b', bold: true }]);
});

test('folds a whitespace-only run into the previous run', () => {
  expect(mergeRuns([{ text: 'Trajan.', italic: true }, { text: ' ' }, { text: 'These', bold: true }]))
    .toEqual([{ text: 'Trajan. ', italic: true }, { text: 'These', bold: true }]);
});

test('does not extend an underline over a folded space', () => {
  expect(mergeRuns([{ text: 'eight', bold: true, underline: true }, { text: ' ' }, { text: 'AND', italic: true }]))
    .toEqual([{ text: 'eight', bold: true, underline: true }, { text: ' AND', italic: true }]);
});

test('leading whitespace run joins the next run', () => {
  expect(mergeRuns([{ text: ' ' }, { text: 'x', bold: true }])).toEqual([{ text: ' x', bold: true }]);
});

test('drops empty runs and keeps text', () => {
  const runs = [{ text: '' }, { text: 'a' }, { text: 'b', gray: true }];
  expect(mergeRuns(runs).map((r) => r.text).join('')).toBe('ab');
});
