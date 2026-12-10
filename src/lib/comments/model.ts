import type { PacketItem } from '@/lib/model/types';
import { sortClues } from '@/lib/render/clues';
import { plainText } from '@/lib/render/richtext';

export type AnchorKind = 'question' | 'clue' | 'answer' | 'leadin' | 'part';
export type Anchor = { kind: AnchorKind; id: string | null };

export type Comment = {
  id: string; packetId: string; itemId: string; parentId: string | null;
  anchor: Anchor; quote: string; body: string; authorId: string | null;
  createdAt: string; editedAt: string | null; resolvedAt: string | null; resolvedBy: string | null;
};

export type CommentRow = {
  id: string; packet_id: string; item_id: string; parent_id: string | null; anchor_kind: AnchorKind; anchor_id: string | null;
  quote: string; body: string; author_id: string | null; created_at: string; edited_at: string | null;
  resolved_at: string | null; resolved_by: string | null;
};

export type Thread = { root: Comment; replies: Comment[] };

export function commentFromRow(r: CommentRow): Comment {
  return {
    id: r.id, packetId: r.packet_id, itemId: r.item_id, parentId: r.parent_id,
    anchor: { kind: r.anchor_kind, id: r.anchor_id }, quote: r.quote, body: r.body, authorId: r.author_id,
    createdAt: r.created_at, editedAt: r.edited_at, resolvedAt: r.resolved_at, resolvedBy: r.resolved_by,
  };
}

export const sameAnchor = (a: Anchor | null, b: Anchor | null) => !!a && !!b && a.kind === b.kind && a.id === b.id;

/** Position of an anchor within its item: [rank, index]; null if the clue/part is gone. */
function anchorPosition(anchor: Anchor, item: PacketItem): number | null {
  switch (anchor.kind) {
    case 'question': return 0;
    case 'clue': {
      if (item.kind !== 'tossup') return null;
      const i = sortClues(item.content.clues).findIndex((c) => c.id === anchor.id);
      return i < 0 ? null : 1 + i;
    }
    case 'answer': return 10_000;
    case 'leadin': return 1;
    case 'part': {
      if (item.kind !== 'bonus') return null;
      const i = item.content.parts.findIndex((p) => p.id === anchor.id);
      return i < 0 ? null : 2 + i;
    }
  }
}

export function anchorLabel(anchor: Anchor, item: PacketItem): string {
  const pos = anchorPosition(anchor, item);
  switch (anchor.kind) {
    case 'question': return 'Question';
    case 'answer': return 'Answer';
    case 'leadin': return 'Lead-in';
    case 'clue': return pos === null ? 'Deleted clue' : `Clue ${pos}`;
    case 'part': return pos === null ? 'Deleted part' : `Part ${pos - 1}`;
  }
}

const QUOTE_MAX = 80;

export function makeQuote(item: PacketItem, anchor: Anchor): string {
  let text = '';
  if (anchor.kind === 'clue' && item.kind === 'tossup') text = plainText(item.content.clues.find((c) => c.id === anchor.id)?.text);
  else if (anchor.kind === 'answer' && item.kind === 'tossup') text = plainText(item.content.answer);
  else if (anchor.kind === 'leadin' && item.kind === 'bonus') text = plainText(item.content.leadin);
  else if (anchor.kind === 'part' && item.kind === 'bonus') text = plainText(item.content.parts.find((p) => p.id === anchor.id)?.text);
  text = text.trim().replace(/\s+/g, ' ');
  return text.length > QUOTE_MAX ? `${text.slice(0, QUOTE_MAX - 1)}…` : text;
}

const byTime = (a: Comment, b: Comment) => a.createdAt.localeCompare(b.createdAt);

/** Threads for one item in panel order (deleted anchors last, oldest first within an anchor). */
export function orderThreads(comments: Comment[], item: PacketItem): { open: Thread[]; resolved: Thread[] } {
  const mine = comments.filter((c) => c.itemId === item.id);
  const replies = new Map<string, Comment[]>();
  for (const c of mine) if (c.parentId) replies.set(c.parentId, [...(replies.get(c.parentId) ?? []), c]);
  const threads = mine
    .filter((c) => !c.parentId)
    .map((root) => ({ root, replies: (replies.get(root.id) ?? []).sort(byTime), pos: anchorPosition(root.anchor, item) ?? Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => a.pos - b.pos || byTime(a.root, b.root))
    .map(({ root, replies: r }) => ({ root, replies: r }));
  return { open: threads.filter((t) => !t.root.resolvedAt), resolved: threads.filter((t) => t.root.resolvedAt) };
}

export function openCounts(comments: Comment[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of comments) if (!c.parentId && !c.resolvedAt) m.set(c.itemId, (m.get(c.itemId) ?? 0) + 1);
  return m;
}

export function authorName(authorId: string | null, profiles: Map<string, { displayName: string }>): string {
  return (authorId && profiles.get(authorId)?.displayName) || 'Former member';
}
