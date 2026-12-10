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

import type { BonusContent, NoteContent, Packet, PacketItem, Section, TossupContent } from '@/lib/model/types';
import { emptyBonus, emptyNote, emptyTossup } from '@/lib/model/factories';

let itemN = 0;
export function item(kind: 'tossup', section?: Section, content?: Partial<TossupContent>): PacketItem;
export function item(kind: 'bonus', section?: Section, content?: Partial<BonusContent>): PacketItem;
export function item(kind: 'note', section?: Section, content?: Partial<NoteContent>): PacketItem;
export function item(kind: PacketItem['kind'], section?: Section, content: object = {}): PacketItem {
  const id = `i${itemN++}`;
  const base = { id, packetId: 'p', position: itemN, updatedAt: '', updatedBy: null };
  if (kind === 'tossup') return { ...base, kind, section: section ?? 'tossups', content: { ...emptyTossup('A'), ...content } };
  if (kind === 'bonus') return { ...base, kind, section: section ?? 'bonuses', content: { ...emptyBonus('A'), ...content } };
  return { ...base, kind, section: section ?? 'tossups', content: { ...emptyNote(), ...content } };
}

export function packet(over: Partial<Packet> = {}): Packet {
  return { id: 'p', name: 'Test', header: ['2026 PACE NSC', 'All-Star Game'], showBonusDifficulty: true, createdAt: '', updatedAt: '', ...over };
}
