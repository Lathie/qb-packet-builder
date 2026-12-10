import type { Clue, Paragraph, RichText, Run, TextNode } from '@/lib/model/types';
import { emptyDoc, fromPlain } from '@/lib/render/richtext';

export const plain = (p: Paragraph) => p.map((r) => r.text).join('');
export const boldText = (p: Paragraph) => p.filter((r) => r.bold).map((r) => r.text).join('');

/** Merge adjacent runs with identical formatting so tests don't depend on run boundaries. */
export function normalize(p: Paragraph): Paragraph {
  const out: Run[] = [];
  const key = (r: Run) => `${!!r.bold}${!!r.italic}${!!r.underline}${!!r.gray}`;
  for (const r of p) {
    if (r.text === '') continue;
    const last = out[out.length - 1];
    if (last && key(last) === key(r)) last.text += r.text;
    else out.push({ ...r });
  }
  return out;
}

/** Build a one-paragraph doc from [text, marks] pairs. */
export function doc(...parts: (string | [string, ...TextNode['marks'] & object[]])[]): RichText {
  const content: TextNode[] = parts.map((p) =>
    typeof p === 'string' ? { type: 'text', text: p } : { type: 'text', text: p[0], marks: p.slice(1) as TextNode['marks'] },
  );
  return { type: 'doc', content: [{ type: 'paragraph', content }] };
}

let n = 0;
export const clue = (difficulty: number, text: string | RichText): Clue => ({
  id: `c${n++}`,
  difficulty,
  text: typeof text === 'string' ? fromPlain(text) : text,
});

export const empty = emptyDoc;
