'use client';
import { useState } from 'react';
import type { PacketItem } from '@/lib/model/types';
import { anchorLabel, makeQuote, orderThreads, type Anchor, type Comment } from '@/lib/comments/model';
import { addComment } from '@/lib/comments/actions';
import { Composer } from './Composer';
import { ThreadCard } from './ThreadCard';

type Props = {
  item: PacketItem | null;
  comments: Comment[];
  profiles: Map<string, { displayName: string }>;
  meId: string;
  /** Set when a bubble in the editor asked to comment on a specific clue/field. */
  composeAnchor: Anchor | null;
  onComposeDone(): void;
  onHighlight(a: Anchor | null): void;
};

const QUESTION: Anchor = { kind: 'question', id: null };

export function CommentsPanel({ item, comments, profiles, meId, composeAnchor, onComposeDone, onHighlight }: Props) {
  const [showResolved, setShowResolved] = useState(false);
  if (!item) return <p className="text-sm text-ink-soft">Pick a question to see its comments.</p>;

  const { open, resolved } = orderThreads(comments, item);
  const anchor = composeAnchor ?? QUESTION;
  const label = anchor.kind === 'question' ? 'Comment on the question' : `Comment on ${anchorLabel(anchor, item)}`;
  const quote = makeQuote(item, anchor);

  return (
    <div className="grid gap-3">
      <div className="rounded-md border border-rule bg-paper p-3">
        <p className="text-sm font-bold mb-1">{label}</p>
        {quote && <p className="qb-text text-[14px] italic text-ink-soft border-l-2 border-rule pl-2 mb-2">{quote}</p>}
        <Composer
          key={`${item.id}:${anchor.kind}:${anchor.id}`}
          label={label}
          autoFocus={!!composeAnchor}
          placeholder="Leave a note for the writer…"
          onCancel={composeAnchor ? onComposeDone : undefined}
          onSubmit={async (body) => {
            await addComment({ packetId: item.packetId, itemId: item.id, anchor, quote, body });
            if (composeAnchor) onComposeDone();
          }}
        />
      </div>

      {open.length === 0 && <p className="text-sm text-ink-soft">No open comments.</p>}
      {open.map((t) => (
        <ThreadCard key={t.root.id} thread={t} label={anchorLabel(t.root.anchor, item)} profiles={profiles} meId={meId} onHighlight={onHighlight} />
      ))}

      {resolved.length > 0 && (
        <>
          <button type="button" className="btn btn-quiet text-[13px] justify-self-start" aria-expanded={showResolved}
            onClick={() => setShowResolved((s) => !s)}>
            {showResolved ? `Hide resolved (${resolved.length})` : `Show resolved (${resolved.length})`}
          </button>
          {showResolved && resolved.map((t) => (
            <ThreadCard key={t.root.id} thread={t} label={anchorLabel(t.root.anchor, item)} profiles={profiles} meId={meId} onHighlight={onHighlight} />
          ))}
        </>
      )}
    </div>
  );
}
