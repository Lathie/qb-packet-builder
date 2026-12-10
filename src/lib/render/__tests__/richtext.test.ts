import { describe, expect, test } from 'vitest';
import type { RichText } from '@/lib/model/types';
import { emptyDoc, fromPlain, isEmpty, plainText, toRuns } from '@/lib/render/richtext';
import { emptyBonus, emptyTossup } from '@/lib/model/factories';

describe('richtext', () => {
  test('toRuns maps marks', () => {
    const doc: RichText = {
      type: 'doc',
      content: [{
        type: 'paragraph',
        content: [
          { type: 'text', text: "Haydn's " },
          { type: 'text', text: 'The Creation', marks: [{ type: 'italic' }, { type: 'bold' }] },
        ],
      }],
    };
    expect(toRuns(doc)).toEqual([
      { text: "Haydn's " },
      { text: 'The Creation', italic: true, bold: true },
    ]);
  });

  test('toRuns maps underline and gray', () => {
    const doc: RichText = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [
        { type: 'text', text: 'Slough', marks: [{ type: 'underline' }] },
        { type: 'text', text: ' (cow)', marks: [{ type: 'gray' }] },
      ] }],
    };
    expect(toRuns(doc)).toEqual([{ text: 'Slough', underline: true }, { text: ' (cow)', gray: true }]);
  });

  test('toRuns joins paragraphs with a space', () => {
    const doc: RichText = { type: 'doc', content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'a' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'b' }] },
    ] };
    expect(plainText(doc)).toBe('a b');
  });

  test('toRuns of empty doc is empty', () => {
    expect(toRuns(emptyDoc())).toEqual([]);
    expect(toRuns({ type: 'doc', content: [{ type: 'paragraph' }] })).toEqual([]);
  });

  test('isEmpty', () => {
    expect(isEmpty(emptyDoc())).toBe(true);
    expect(isEmpty(fromPlain('  '))).toBe(true);
    expect(isEmpty(fromPlain('x'))).toBe(false);
  });

  test('fromPlain round-trips text', () => {
    expect(plainText(fromPlain('Hello (*) world'))).toBe('Hello (*) world');
  });
});

describe('factories', () => {
  test('emptyBonus has e/m/h parts worth 10', () => {
    expect(emptyBonus('Al').parts.map((p) => [p.value, p.difficulty])).toEqual([[10, 'e'], [10, 'm'], [10, 'h']]);
    expect(emptyBonus('Al').author).toBe('Al');
  });

  test('emptyTossup has one clue at difficulty 0', () => {
    const t = emptyTossup('Al');
    expect(t.clues.map((c) => c.difficulty)).toEqual([0]);
    expect(t.author).toBe('Al');
    expect(t.editor).toBe('');
  });
});
