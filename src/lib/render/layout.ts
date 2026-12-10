import type { AnswerFields, Paragraph, Run, TossupContent } from '@/lib/model/types';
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
  const body = applyPower(joinGroups(sortClues(t.clues).map((c) => toRuns(c.text)), ' '));
  const first = [...lead(n, t.moderatorNote, body.length === 0), ...body];
  return withAttribution([first, answerLine(t)], t.author, t.editor);
}
