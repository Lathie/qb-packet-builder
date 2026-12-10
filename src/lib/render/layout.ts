import type { AnswerFields, BonusContent, NoteContent, Packet, PacketItem, Paragraph, Run, TossupContent } from '@/lib/model/types';
import { sortClues } from './clues';
import { isEmpty, toRuns } from './richtext';

const POWER = '(*)';

/** Bold everything up to and including the first "(*)", which may span several runs. */
export function applyPower(runs: Run[]): Run[] {
  const text = runs.map((r) => r.text).join('');
  const i = text.indexOf(POWER);
  if (i < 0) return runs.map((r) => ({ ...r }));
  const cut = i + POWER.length;
  const out: Run[] = [];
  let offset = 0;
  for (const r of runs) {
    const start = offset;
    const end = offset + r.text.length;
    offset = end;
    if (end <= cut) out.push({ ...r, bold: true });
    else if (start >= cut) out.push({ ...r });
    else {
      out.push({ ...r, text: r.text.slice(0, cut - start), bold: true });
      out.push({ ...r, text: r.text.slice(cut - start) });
    }
  }
  return out;
}

/** Trim whitespace at the outer edges of a run list (dropping runs that become empty). */
export function trimRuns(runs: Run[]): Run[] {
  const out = runs.map((r) => ({ ...r }));
  while (out.length && (out[0].text = out[0].text.replace(/^\s+/, '')) === '') out.shift();
  while (out.length && (out[out.length - 1].text = out[out.length - 1].text.replace(/\s+$/, '')) === '') out.pop();
  return out;
}

function italicize(runs: Run[]): Run[] {
  return runs.map((r) => ({ ...r, italic: true }));
}

/** Join groups of runs with a separator, skipping empty groups. */
function joinGroups(groups: Run[][], sep: string): Run[] {
  const out: Run[] = [];
  for (const g of groups.filter((g) => g.length > 0)) {
    if (out.length > 0) out.push({ text: sep });
    out.push(...g);
  }
  return out;
}

export function answerLine(f: AnswerFields, label = 'ANSWER: '): Paragraph {
  const line: Run[] = [{ text: label }, ...toRuns(f.answer)];
  const extras: Run[][] = [];
  if (!isEmpty(f.accept)) extras.push([{ text: 'accept ' }, ...toRuns(f.accept)]);
  if (!isEmpty(f.prompt)) extras.push([{ text: 'prompt on ' }, ...toRuns(f.prompt)]);
  if (!isEmpty(f.reject)) extras.push([{ text: 'reject ' }, ...toRuns(f.reject)]);
  if (extras.length > 0) line.push({ text: ' [' }, ...joinGroups(extras, '; '), { text: ']' });
  if (!isEmpty(f.answerNotes)) line.push({ text: ' (' }, ...toRuns(f.answerNotes), { text: ')' });
  return line;
}

export function attribution(author: string, editor: string): Paragraph {
  const a = author.trim();
  const e = editor.trim();
  if (!a && !e) return [];
  const inner = a && e ? `${a}, ed. ${e}` : a || `ed. ${e}`;
  return [{ text: `<${inner}>` }];
}

/** Number + optional italic moderator note (+ space before the body if both exist). */
function lead(n: number, moderatorNote: AnswerFields['answer'], bodyEmpty: boolean): Run[] {
  const runs: Run[] = [{ text: `${n}. `, bold: true }];
  if (!isEmpty(moderatorNote)) {
    runs.push(...italicize(toRuns(moderatorNote)));
    if (!bodyEmpty) runs.push({ text: ' ' });
  }
  return runs;
}

function withAttribution(paragraphs: Paragraph[], author: string, editor: string): Paragraph[] {
  const a = attribution(author, editor);
  return a.length ? [...paragraphs, a] : paragraphs;
}

export function layoutTossup(t: TossupContent, n: number): Paragraph[] {
  const body = applyPower(joinGroups(sortClues(t.clues).map((c) => trimRuns(toRuns(c.text))), ' '));
  const first = [...lead(n, t.moderatorNote, body.length === 0), ...body];
  return withAttribution([first, answerLine(t)], t.author, t.editor);
}

export type Block =
  | { type: 'header'; lines: string[] }
  | { type: 'heading'; text: 'Tossups' | 'Bonuses' }
  | { type: 'item'; itemId: string; kind: PacketItem['kind']; paragraphs: Paragraph[] }
  | { type: 'pageBreak' };
export type PacketLayout = Block[];

export function layoutBonus(b: BonusContent, n: number, showDifficulty: boolean): Paragraph[] {
  const leadin = toRuns(b.leadin);
  const paragraphs: Paragraph[] = [[...lead(n, b.moderatorNote, leadin.length === 0), ...leadin]];
  for (const part of b.parts) {
    const label = `[${part.value}${showDifficulty ? part.difficulty : ''}] `;
    paragraphs.push([{ text: label }, ...toRuns(part.text)]);
    paragraphs.push(answerLine(part));
  }
  return withAttribution(paragraphs, b.author, b.editor);
}

export function layoutNote(n: NoteContent): Paragraph[] {
  const runs = toRuns(n.text);
  return runs.length ? [runs] : [];
}

const SECTION_ORDER = { tossups: 0, bonuses: 1 } as const;

/** Items in print order: tossups section then bonuses section, each by position. */
export function orderedItems(items: PacketItem[]): PacketItem[] {
  return [...items].sort((a, b) => SECTION_ORDER[a.section] - SECTION_ORDER[b.section] || a.position - b.position);
}

/** Tossups numbered 1..n and bonuses 1..m in print order; notes get no number. */
export function itemNumbers(items: PacketItem[]): Map<string, number> {
  const nums = new Map<string, number>();
  let t = 0;
  let b = 0;
  for (const it of orderedItems(items)) {
    if (it.kind === 'tossup') nums.set(it.id, ++t);
    else if (it.kind === 'bonus') nums.set(it.id, ++b);
  }
  return nums;
}

function layoutWithNumber(item: PacketItem, n: number, showDifficulty: boolean): Paragraph[] {
  switch (item.kind) {
    case 'tossup': return layoutTossup(item.content, n);
    case 'bonus': return layoutBonus(item.content, n, showDifficulty);
    case 'note': return layoutNote(item.content);
  }
}

export function layoutItem(item: PacketItem, items: PacketItem[], showDifficulty: boolean): Paragraph[] {
  const n = itemNumbers(items.some((i) => i.id === item.id) ? items : [...items, item]).get(item.id) ?? 0;
  return layoutWithNumber(item, n, showDifficulty);
}

export function layoutPacket(packet: Packet, items: PacketItem[]): PacketLayout {
  const blocks: Block[] = [];
  const lines = packet.header.map((l) => l.trim()).filter((l) => l !== '');
  if (lines.length) blocks.push({ type: 'header', lines });
  const nums = itemNumbers(items);
  const ordered = orderedItems(items);
  const toBlock = (it: PacketItem): Block => ({
    type: 'item', itemId: it.id, kind: it.kind,
    paragraphs: layoutWithNumber(it, nums.get(it.id) ?? 0, packet.showBonusDifficulty),
  });
  const tossupSection = ordered.filter((i) => i.section === 'tossups');
  const bonusSection = ordered.filter((i) => i.section === 'bonuses');
  const hasBonuses = items.some((i) => i.kind === 'bonus');
  if (hasBonuses) blocks.push({ type: 'heading', text: 'Tossups' });
  blocks.push(...tossupSection.map(toBlock));
  if (bonusSection.length) {
    blocks.push({ type: 'pageBreak' }, { type: 'heading', text: 'Bonuses' });
    blocks.push(...bonusSection.map(toBlock));
  }
  return blocks;
}

const styleKey = (r: Run) => `${!!r.bold}${!!r.italic}${!!r.underline}${!!r.gray}`;

/**
 * Normalize runs for rendering: drop empty runs, fold whitespace-only runs into a neighbour
 * (the PDF engine breaks lines at standalone space runs), then merge same-style neighbours.
 */
export function mergeRuns(p: Paragraph): Paragraph {
  const out: Run[] = [];
  let carry = ''; // leading whitespace waiting for a run to attach to
  for (const r of p) {
    if (r.text === '') continue;
    if (r.text.trim() === '') {
      const prev = out[out.length - 1];
      if (prev && !prev.underline) prev.text += r.text;
      else carry += r.text;
      continue;
    }
    const run = { ...r, text: carry + r.text };
    carry = '';
    const prev = out[out.length - 1];
    if (prev && styleKey(prev) === styleKey(run)) prev.text += run.text;
    else out.push(run);
  }
  if (carry) {
    const prev = out[out.length - 1];
    if (prev) prev.text += carry;
    else out.push({ text: carry });
  }
  return out;
}
