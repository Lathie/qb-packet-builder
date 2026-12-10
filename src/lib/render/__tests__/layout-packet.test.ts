import { describe, expect, test } from 'vitest';
import type { BonusContent, BonusPart } from '@/lib/model/types';
import { emptyBonus, newBonusPart } from '@/lib/model/factories';
import { fromPlain } from '@/lib/render/richtext';
import { itemNumbers, layoutBonus, layoutItem, layoutNote, layoutPacket } from '@/lib/render/layout';
import { item, packet, plain } from './helpers';

function part(d: BonusPart['difficulty'], text: string, answer: string): BonusPart {
  return { ...newBonusPart(d), text: fromPlain(text), answer: fromPlain(answer) };
}
function bonus(over: Partial<BonusContent>): BonusContent {
  return { ...emptyBonus('Al'), ...over };
}

describe('layoutBonus', () => {
  const b = bonus({
    leadin: fromPlain('Name these things. For 10 points each:'),
    parts: [part('e', 'Part one.', 'A'), part('m', 'Part two.', 'B'), part('h', 'Part three.', 'C')],
  });

  test('bonus format', () => {
    expect(layoutBonus(b, 1, true).map(plain)).toEqual([
      '1. Name these things. For 10 points each:',
      '[10e] Part one.', 'ANSWER: A',
      '[10m] Part two.', 'ANSWER: B',
      '[10h] Part three.', 'ANSWER: C',
      '<Al>',
    ]);
  });

  test('no bold in bonuses except the number', () => {
    const withPower = bonus({ leadin: fromPlain('Lead (*) in.'), parts: [] });
    const runs = layoutBonus(withPower, 4, true)[0];
    expect(runs.filter((r) => r.bold).map((r) => r.text).join('')).toBe('4. ');
  });

  test('bonus difficulty toggle off', () => {
    expect(plain(layoutBonus(b, 1, false)[1])).toBe('[10] Part one.');
  });

  test('custom part value', () => {
    const b2 = bonus({ parts: [{ ...part('m', 'x', 'y'), value: 15 }] });
    expect(plain(layoutBonus(b2, 1, true)[1])).toBe('[15m] x');
  });

  test('bonus with zero parts', () => {
    expect(layoutBonus(bonus({ leadin: fromPlain('Lead.'), parts: [] }), 2, true).map(plain)).toEqual(['2. Lead.', '<Al>']);
  });

  test('moderator note italic before leadin', () => {
    const p = layoutBonus(bonus({ moderatorNote: fromPlain('Note.'), leadin: fromPlain('Lead.'), parts: [] }), 1, true)[0];
    expect(plain(p)).toBe('1. Note. Lead.');
    expect(p.find((r) => r.text === 'Note.')?.italic).toBe(true);
  });
});

describe('layoutNote', () => {
  test('note text', () => expect(layoutNote({ text: fromPlain('Back to normal!') }).map(plain)).toEqual(['Back to normal!']));
  test('empty note', () => expect(layoutNote({ text: fromPlain('') })).toEqual([]));
});

describe('itemNumbers', () => {
  test('numbering skips notes and is per section', () => {
    const t1 = item('tossup'); const n = item('note'); const t2 = item('tossup');
    const b1 = item('bonus'); const b2 = item('bonus');
    const nums = itemNumbers([b2, t2, n, b1, t1]); // unordered input
    expect(nums.get(t1.id)).toBe(1);
    expect(nums.get(t2.id)).toBe(2);
    expect(nums.get(b1.id)).toBe(1);
    expect(nums.get(b2.id)).toBe(2);
    expect(nums.has(n.id)).toBe(false);
  });
});

describe('layoutItem', () => {
  test('uses packet numbering', () => {
    const t1 = item('tossup'); const t2 = item('tossup', 'tossups', { clues: [] });
    expect(plain(layoutItem(t2, [t1, t2], true)[0]).trimEnd()).toBe('2.');
  });
});

describe('layoutPacket', () => {
  test('packet without bonuses has no headings', () => {
    const l = layoutPacket(packet(), [item('tossup'), item('tossup')]);
    expect(l.map((b) => b.type)).toEqual(['header', 'item', 'item']);
  });

  test('packet with bonuses', () => {
    const l = layoutPacket(packet(), [item('tossup'), item('bonus')]);
    expect(l.map((b) => b.type)).toEqual(['header', 'heading', 'item', 'pageBreak', 'heading', 'item']);
    expect(l.filter((b) => b.type === 'heading').map((b) => (b as { text: string }).text)).toEqual(['Tossups', 'Bonuses']);
  });

  test('items ordered by position within section', () => {
    const a = item('tossup'); const b = item('tossup');
    const l = layoutPacket(packet(), [{ ...a, position: 2 }, { ...b, position: 1 }]);
    expect(l.filter((x) => x.type === 'item').map((x) => (x as { itemId: string }).itemId)).toEqual([b.id, a.id]);
  });

  test('blank header lines dropped', () => {
    const l = layoutPacket(packet({ header: ['2026 PACE NSC', '', '  ', 'All-Star Game'] }), []);
    expect(l[0]).toEqual({ type: 'header', lines: ['2026 PACE NSC', 'All-Star Game'] });
  });

  test('empty header produces no header block', () => {
    expect(layoutPacket(packet({ header: [] }), [item('tossup')]).map((b) => b.type)).toEqual(['item']);
  });

  test('note item block carries kind note', () => {
    const l = layoutPacket(packet({ header: [] }), [item('note', 'tossups', { text: fromPlain('Hi') })]);
    expect(l[0]).toMatchObject({ type: 'item', kind: 'note' });
  });
});
