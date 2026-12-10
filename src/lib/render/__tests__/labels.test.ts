import { expect, test } from 'vitest';
import { fromPlain } from '@/lib/render/richtext';
import { newBonusPart } from '@/lib/model/factories';
import { itemLabel } from '@/lib/render/labels';
import { item } from './helpers';

test('tossup label is number + answer', () => {
  expect(itemLabel(item('tossup', 'tossups', { answer: fromPlain('Slough') }), 2)).toBe('2. Slough');
});
test('tossup without answer', () => {
  expect(itemLabel(item('tossup'), 1)).toBe('1. (no answer yet)');
});
test('bonus label joins part answers', () => {
  const parts = ['A', '', 'C'].map((a) => ({ ...newBonusPart('m'), answer: fromPlain(a) }));
  expect(itemLabel(item('bonus', 'bonuses', { parts }), 3)).toBe('B3. A / … / C');
});
test('note label truncates at 40 chars', () => {
  const text = 'Note to players: these next questions are mashups of two answers';
  expect(itemLabel(item('note', 'tossups', { text: fromPlain(text) }), 0)).toBe(`Note: ${text.slice(0, 40)}…`);
});
