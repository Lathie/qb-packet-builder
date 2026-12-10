import type { RichText, Run } from '@/lib/model/types';

export function emptyDoc(): RichText {
  return { type: 'doc', content: [{ type: 'paragraph' }] };
}

export function fromPlain(text: string): RichText {
  if (text === '') return emptyDoc();
  return { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] };
}

/** Flatten a rich-text doc into styled runs. Paragraphs are joined by a single space. */
export function toRuns(rt: RichText | null | undefined): Run[] {
  const runs: Run[] = [];
  const paragraphs = rt?.content ?? [];
  let first = true;
  for (const p of paragraphs) {
    const nodes = (p.content ?? []).filter((n) => n.type === 'text' && n.text !== '');
    if (nodes.length === 0) continue;
    if (!first) runs.push({ text: ' ' });
    first = false;
    for (const n of nodes) {
      const run: Run = { text: n.text };
      for (const m of n.marks ?? []) run[m.type] = true;
      runs.push(run);
    }
  }
  return runs;
}

export function plainText(rt: RichText | null | undefined): string {
  return toRuns(rt).map((r) => r.text).join('');
}

export function isEmpty(rt: RichText | null | undefined): boolean {
  return plainText(rt).trim() === '';
}
