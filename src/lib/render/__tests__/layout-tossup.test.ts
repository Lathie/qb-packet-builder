import { describe, expect, test } from 'vitest';
import type { AnswerFields, TossupContent } from '@/lib/model/types';
import { emptyTossup } from '@/lib/model/factories';
import { fromPlain } from '@/lib/render/richtext';
import { answerLine, applyPower, attribution, layoutTossup } from '@/lib/render/layout';
import { boldText, clue, doc, normalize, plain } from './helpers';

function tossup(over: Partial<TossupContent>): TossupContent {
  return { ...emptyTossup('Forrest Weintraub'), ...over };
}
function answers(over: Partial<Record<keyof AnswerFields, string>>): AnswerFields {
  return {
    answer: fromPlain(over.answer ?? ''),
    accept: fromPlain(over.accept ?? ''),
    prompt: fromPlain(over.prompt ?? ''),
    reject: fromPlain(over.reject ?? ''),
    answerNotes: fromPlain(over.answerNotes ?? ''),
  };
}

describe('layoutTossup', () => {
  test('orders clues by difficulty', () => {
    const p = layoutTossup(tossup({ clues: [clue(1, 'Second.'), clue(0, 'First.'), clue(2, 'For 10 points, name this.')] }), 1);
    expect(plain(p[0])).toBe('1. First. Second. For 10 points, name this.');
  });

  test('bolds through first (*)', () => {
    const p = layoutTossup(tossup({ clues: [clue(0, 'Hard clue (*) easy part.'), clue(1, 'For 10 points, x.')] }), 1);
    expect(boldText(p[0])).toBe('1. Hard clue (*)');
  });

  test('only the first (*) counts', () => {
    const p = layoutTossup(tossup({ clues: [clue(0, 'a (*) b (*) c')] }), 1);
    expect(boldText(p[0])).toBe('1. a (*)');
  });

  test('keeps italics inside power as bold-italic', () => {
    const p = layoutTossup(tossup({ clues: [clue(0, doc('Haydn’s ', ['The Creation', { type: 'italic' }], ' was inspired (*) by'))] }), 2);
    const run = normalize(p[0]).find((r) => r.text === 'The Creation');
    expect(run).toEqual({ text: 'The Creation', italic: true, bold: true });
  });

  test('moderator note italic and not bold', () => {
    const p = normalize(layoutTossup(tossup({ moderatorNote: fromPlain('Two answers required.'), clues: [clue(0, 'During (*) a year')] }), 1)[0]);
    expect(p[0]).toEqual({ text: '1. ', bold: true });
    expect(p[1]).toEqual({ text: 'Two answers required.', italic: true });
    expect(p[2]).toEqual({ text: ' ' });
    expect(p[3]).toEqual({ text: 'During (*)', bold: true });
  });

  test('empty clues are skipped without double spaces', () => {
    const p = layoutTossup(tossup({ clues: [clue(0, 'A.'), clue(1, ''), clue(2, 'B.')] }), 3);
    expect(plain(p[0])).toBe('3. A. B.');
  });

  test('clues with stray edge spaces join with a single space', () => {
    const p = layoutTossup(tossup({ clues: [clue(0, 'Foo (*) '), clue(1, '  bar.  ')] }), 3);
    expect(plain(p[0])).toBe('3. Foo (*) bar.');
  });

  test('answer and attribution paragraphs', () => {
    const p = layoutTossup(tossup({ clues: [clue(0, 'x')], ...answers({ answer: 'Slough' }) }), 2);
    expect(p.map(plain)).toEqual(['2. x', 'ANSWER: Slough', '<Forrest Weintraub>']);
  });

  test('blank tossup has no stray spaces', () => {
    const p = layoutTossup(emptyTossup(''), 1);
    expect(p).toHaveLength(2);
    expect(plain(p[0]).trimEnd()).toBe('1.');
    expect(plain(p[1]).trimEnd()).toBe('ANSWER:');
  });
});

describe('applyPower', () => {
  test('applyPower splits across runs', () => {
    expect(applyPower([{ text: 'visit to (' }, { text: '*) William', italic: true }])).toEqual([
      { text: 'visit to (', bold: true },
      { text: '*)', italic: true, bold: true },
      { text: ' William', italic: true },
    ]);
  });

  test('no (*) leaves runs unchanged', () => {
    const runs = [{ text: 'abc' }];
    expect(applyPower(runs)).toEqual([{ text: 'abc' }]);
  });

  test('(*) at the very end bolds everything', () => {
    expect(boldText(applyPower([{ text: 'all of it (*)' }]))).toBe('all of it (*)');
  });
});

describe('answerLine', () => {
  test('answer line with all parts', () => {
    const line = answerLine(answers({ answer: 'Slough', accept: 'Slow', prompt: 'town', reject: 'London', answerNotes: 'rhymes with “cow”' }));
    expect(plain(line)).toBe('ANSWER: Slough [accept Slow; prompt on town; reject London] (rhymes with “cow”)');
  });

  test('answer line with only prompt', () => {
    expect(plain(answerLine(answers({ answer: 'the Kim family', prompt: 'Koreans' })))).toBe('ANSWER: the Kim family [prompt on Koreans]');
  });

  test('answer line with nothing extra has no brackets', () => {
    expect(plain(answerLine(answers({ answer: 'Troy' })))).toBe('ANSWER: Troy');
  });

  test('keeps answer formatting', () => {
    const f = { ...answers({}), answer: doc(['Slough', { type: 'bold' }, { type: 'underline' }]) };
    expect(normalize(answerLine(f))).toEqual([{ text: 'ANSWER: ' }, { text: 'Slough', bold: true, underline: true }]);
  });

  test('custom label', () => {
    expect(plain(answerLine(answers({ answer: 'x' }), 'A: '))).toBe('A: x');
  });
});

describe('attribution', () => {
  test('author only', () => expect(plain(attribution('Forrest Weintraub', ''))).toBe('<Forrest Weintraub>'));
  test('author and editor', () => expect(plain(attribution('A', 'B'))).toBe('<A, ed. B>'));
  test('both blank', () => expect(attribution('', '  ')).toEqual([]));
  test('editor only', () => expect(plain(attribution('', 'B'))).toBe('<ed. B>'));
});

