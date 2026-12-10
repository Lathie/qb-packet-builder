import { describe, expect, test } from 'vitest';
import type { PacketItem } from '@/lib/model/types';
import { emptyBonus, emptyTossup, newBonusPart } from '@/lib/model/factories';
import { fromPlain } from '@/lib/render/richtext';
import {
  anchorLabel, authorName, commentFromRow, makeQuote, openCounts, orderThreads,
  type Anchor, type Comment, type CommentRow,
} from '@/lib/comments/model';

const tossup: PacketItem = {
  id: 't', packetId: 'p', section: 'tossups', position: 1, updatedAt: '', updatedBy: null, kind: 'tossup',
  content: {
    ...emptyTossup('A'),
    clues: [
      { id: 'cB', difficulty: 5, text: fromPlain('Second printed clue.') },
      { id: 'cA', difficulty: 0, text: fromPlain('First printed clue.') },
      { id: 'cC', difficulty: 9, text: fromPlain('x'.repeat(100)) },
    ],
    answer: fromPlain('Slough'),
  },
};
const parts = [newBonusPart('e'), newBonusPart('m'), newBonusPart('h')].map((p, i) => ({ ...p, text: fromPlain(`Part text ${i + 1}`) }));
const bonus: PacketItem = {
  id: 'b', packetId: 'p', section: 'bonuses', position: 1, updatedAt: '', updatedBy: null, kind: 'bonus',
  content: { ...emptyBonus('A'), leadin: fromPlain('Lead in.'), parts },
};

let n = 0;
function c(anchor: Anchor, over: Partial<Comment> = {}): Comment {
  n += 1;
  return {
    id: `c${n}`, packetId: 'p', itemId: 't', parentId: null, anchor, quote: '', body: `body ${n}`, authorId: 'u1',
    createdAt: `2026-12-10T10:00:${String(n).padStart(2, '0')}Z`, editedAt: null, resolvedAt: null, resolvedBy: null, ...over,
  };
}

describe('commentFromRow', () => {
  test('maps all fields', () => {
    const row: CommentRow = {
      id: 'x', packet_id: 'p', item_id: 't', parent_id: null, anchor_kind: 'clue', anchor_id: 'cA', quote: 'q', body: 'b',
      author_id: 'u', created_at: 'c', edited_at: 'e', resolved_at: 'r', resolved_by: 'rb',
    };
    expect(commentFromRow(row)).toEqual({
      id: 'x', packetId: 'p', itemId: 't', parentId: null, anchor: { kind: 'clue', id: 'cA' }, quote: 'q', body: 'b',
      authorId: 'u', createdAt: 'c', editedAt: 'e', resolvedAt: 'r', resolvedBy: 'rb',
    });
  });
});

describe('anchorLabel', () => {
  test('labels', () => {
    expect(anchorLabel({ kind: 'question', id: null }, tossup)).toBe('Question');
    expect(anchorLabel({ kind: 'clue', id: 'cB' }, tossup)).toBe('Clue 2');
    expect(anchorLabel({ kind: 'answer', id: null }, tossup)).toBe('Answer');
    expect(anchorLabel({ kind: 'leadin', id: null }, bonus)).toBe('Lead-in');
    expect(anchorLabel({ kind: 'part', id: parts[2].id }, bonus)).toBe('Part 3');
  });

  test('label follows reorder', () => {
    if (tossup.kind !== 'tossup') throw new Error();
    const moved: PacketItem = { ...tossup, content: { ...tossup.content, clues: tossup.content.clues.map((x) => (x.id === 'cB' ? { ...x, difficulty: -1 } : x)) } };
    expect(anchorLabel({ kind: 'clue', id: 'cB' }, moved)).toBe('Clue 1');
  });

  test('deleted clue anchor', () => {
    expect(anchorLabel({ kind: 'clue', id: 'gone' }, tossup)).toBe('Deleted clue');
    expect(anchorLabel({ kind: 'part', id: 'gone' }, bonus)).toBe('Deleted part');
  });
});

describe('makeQuote', () => {
  test('clue text, truncated at 80 with an ellipsis', () => {
    expect(makeQuote(tossup, { kind: 'clue', id: 'cA' })).toBe('First printed clue.');
    const q = makeQuote(tossup, { kind: 'clue', id: 'cC' });
    expect(q).toHaveLength(80);
    expect(q.endsWith('…')).toBe(true);
  });
  test('answer, lead-in, part, question', () => {
    expect(makeQuote(tossup, { kind: 'answer', id: null })).toBe('Slough');
    expect(makeQuote(bonus, { kind: 'leadin', id: null })).toBe('Lead in.');
    expect(makeQuote(bonus, { kind: 'part', id: parts[1].id })).toBe('Part text 2');
    expect(makeQuote(tossup, { kind: 'question', id: null })).toBe('');
  });
});

describe('orderThreads', () => {
  test('question, clues in print order, answer; oldest first; deleted last; resolved split', () => {
    const ans = c({ kind: 'answer', id: null });
    const clue2 = c({ kind: 'clue', id: 'cB' });
    const gone = c({ kind: 'clue', id: 'gone' });
    const clue1a = c({ kind: 'clue', id: 'cA' });
    const q = c({ kind: 'question', id: null });
    const clue1b = c({ kind: 'clue', id: 'cA' });
    const reply2 = c({ kind: 'clue', id: 'cA' }, { parentId: clue1a.id, createdAt: '2026-12-10T11:00:02Z' });
    const reply1 = c({ kind: 'clue', id: 'cA' }, { parentId: clue1a.id, createdAt: '2026-12-10T11:00:01Z' });
    const done = c({ kind: 'question', id: null }, { resolvedAt: 'r' });
    const { open, resolved } = orderThreads([ans, clue2, gone, clue1a, q, clue1b, reply2, reply1, done], tossup);
    expect(open.map((t) => t.root.id)).toEqual([q.id, clue1a.id, clue1b.id, clue2.id, ans.id, gone.id]);
    expect(open[1].replies.map((r) => r.id)).toEqual([reply1.id, reply2.id]);
    expect(resolved.map((t) => t.root.id)).toEqual([done.id]);
  });

  test('bonus order: bonus, lead-in, parts in order', () => {
    const p3 = c({ kind: 'part', id: parts[2].id }, { itemId: 'b' });
    const lead = c({ kind: 'leadin', id: null }, { itemId: 'b' });
    const p1 = c({ kind: 'part', id: parts[0].id }, { itemId: 'b' });
    const whole = c({ kind: 'question', id: null }, { itemId: 'b' });
    expect(orderThreads([p3, lead, p1, whole], bonus).open.map((t) => t.root.id)).toEqual([whole.id, lead.id, p1.id, p3.id]);
  });

  test('only this item', () => {
    const other = c({ kind: 'question', id: null }, { itemId: 'zzz' });
    expect(orderThreads([other], tossup).open).toEqual([]);
  });
});

describe('openCounts', () => {
  test('counts unresolved roots only', () => {
    const root = c({ kind: 'question', id: null });
    const reply = c({ kind: 'question', id: null }, { parentId: root.id });
    const done = c({ kind: 'question', id: null }, { resolvedAt: 'r' });
    const otherItem = c({ kind: 'question', id: null }, { itemId: 'b' });
    const m = openCounts([root, reply, done, otherItem]);
    expect(m.get('t')).toBe(1);
    expect(m.get('b')).toBe(1);
  });
});

describe('authorName', () => {
  const profiles = new Map([['u1', { displayName: 'Alice' }]]);
  test('known', () => expect(authorName('u1', profiles)).toBe('Alice'));
  test('authorName of removed user', () => {
    expect(authorName(null, profiles)).toBe('Former member');
    expect(authorName('gone', profiles)).toBe('Former member');
  });
});
