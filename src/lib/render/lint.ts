import type { PacketItem } from '@/lib/model/types';
import { sortClues } from './clues';
import { itemNumbers, orderedItems } from './layout';
import { isEmpty, plainText } from './richtext';

export type LintCode = 'missing-for-10' | 'missing-for-10-each' | 'no-power' | 'multiple-power' | 'empty-answer' | 'empty-clue';
export type LintIssue = { itemId: string; label: string; code: LintCode; message: string };

const MESSAGES: Record<LintCode, string> = {
  'missing-for-10': 'Last clue doesn’t contain “For 10 points”.',
  'missing-for-10-each': 'Lead-in doesn’t contain “For 10 points each”.',
  'no-power': 'No power mark (*).',
  'multiple-power': 'More than one power mark (*).',
  'empty-answer': 'Answer is empty.',
  'empty-clue': 'A clue is empty.',
};

const countPower = (s: string) => s.split('(*)').length - 1;

export function lintPacket(items: PacketItem[], opts: { checkForTenPoints: boolean }): LintIssue[] {
  const nums = itemNumbers(items);
  const issues: LintIssue[] = [];
  for (const it of orderedItems(items)) {
    if (it.kind === 'note') continue;
    const label = `${it.kind === 'tossup' ? 'Tossup' : 'Bonus'} ${nums.get(it.id)}`;
    const add = (code: LintCode) => issues.push({ itemId: it.id, label, code, message: MESSAGES[code] });

    if (it.kind === 'tossup') {
      const clues = sortClues(it.content.clues);
      const last = clues[clues.length - 1];
      if (opts.checkForTenPoints && !(last && /for 10 points/i.test(plainText(last.text)))) add('missing-for-10');
      const power = clues.reduce((n, c) => n + countPower(plainText(c.text)), 0);
      if (power === 0) add('no-power');
      if (power > 1) add('multiple-power');
      if (isEmpty(it.content.answer)) add('empty-answer');
      if (clues.some((c) => isEmpty(c.text))) add('empty-clue');
    } else {
      if (opts.checkForTenPoints && !/for 10 points each/i.test(plainText(it.content.leadin))) add('missing-for-10-each');
      if (it.content.parts.some((p) => isEmpty(p.answer))) add('empty-answer');
    }
  }
  return issues;
}
