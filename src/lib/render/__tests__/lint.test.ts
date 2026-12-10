import { describe, expect, test } from 'vitest';
import { newBonusPart } from '@/lib/model/factories';
import { fromPlain } from '@/lib/render/richtext';
import { lintPacket } from '@/lib/render/lint';
import { clue, item } from './helpers';

const on = { checkForTenPoints: true };
const off = { checkForTenPoints: false };

function goodTossup(clues = [clue(0, 'Hard (*) clue.'), clue(1, 'For 10 points, name this.')]) {
  return item('tossup', 'tossups', { clues, answer: fromPlain('Troy') });
}
function goodBonus(leadin = 'Answer these. For 10 points each:') {
  const parts = (['e', 'm', 'h'] as const).map((d) => ({ ...newBonusPart(d), text: fromPlain('x'), answer: fromPlain('y') }));
  return item('bonus', 'bonuses', { leadin: fromPlain(leadin), parts });
}
const codes = (issues: { code: string }[]) => issues.map((i) => i.code);

describe('lintPacket', () => {
  test('good tossup has no issues', () => expect(lintPacket([goodTossup()], on)).toEqual([]));

  test('last clue lacking phrase is flagged', () => {
    const issues = lintPacket([goodTossup([clue(0, 'Hard (*) clue.'), clue(1, 'Name this.')])], on);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code: 'missing-for-10', label: 'Tossup 1' });
  });

  test('checkbox off skips the phrase check', () => {
    expect(lintPacket([goodTossup([clue(0, 'Hard (*) clue.'), clue(1, 'Name this.')])], off)).toEqual([]);
  });

  test('phrase only in a non-last clue is still flagged', () => {
    const t = goodTossup([clue(5, 'For 10 points, early (*).'), clue(9, 'Last one.')]);
    expect(codes(lintPacket([t], on))).toEqual(['missing-for-10']);
  });

  test('case-insensitive', () => {
    expect(lintPacket([goodTossup([clue(0, 'a (*)'), clue(1, 'for 10 POINTS, name it.')])], on)).toEqual([]);
  });

  test('no (*) flagged regardless of checkbox', () => {
    expect(codes(lintPacket([goodTossup([clue(0, 'For 10 points, x.')])], off))).toEqual(['no-power']);
  });

  test('multiple (*) across clues', () => {
    expect(codes(lintPacket([goodTossup([clue(0, 'a (*)'), clue(1, 'b (*) For 10 points')])], on))).toEqual(['multiple-power']);
  });

  test('empty answer and empty clue', () => {
    const t = item('tossup', 'tossups', { clues: [clue(0, 'a (*)'), clue(1, ''), clue(2, 'For 10 points, x')] });
    expect(codes(lintPacket([t], on)).sort()).toEqual(['empty-answer', 'empty-clue']);
  });

  test('bonus leadin with phrase ok', () => expect(lintPacket([goodBonus()], on)).toEqual([]));

  test('bonus leadin without phrase flagged', () => {
    const issues = lintPacket([goodBonus('For ten points each:')], on);
    expect(issues).toEqual([expect.objectContaining({ code: 'missing-for-10-each', label: 'Bonus 1' })]);
    expect(lintPacket([goodBonus('For ten points each:')], off)).toEqual([]);
  });

  test('bonus part with empty answer', () => {
    const b = goodBonus();
    if (b.kind !== 'bonus') throw new Error();
    b.content.parts[1].answer = fromPlain('');
    expect(lintPacket([b], on)).toEqual([expect.objectContaining({ code: 'empty-answer', label: 'Bonus 1' })]);
  });

  test('notes are ignored and numbering follows packet order', () => {
    const t1 = goodTossup(); const n = item('note'); const t2 = goodTossup([clue(0, 'x')]);
    const issues = lintPacket([t1, n, t2], on);
    expect(issues.every((i) => i.label === 'Tossup 2')).toBe(true);
    expect(issues.length).toBeGreaterThan(0);
  });

  test('issues have messages', () => {
    const [issue] = lintPacket([goodTossup([clue(0, 'x (*)'), clue(1, 'y')])], on);
    expect(issue.message).toMatch(/For 10 points/);
    expect(issue.itemId).toBeTruthy();
  });
});
