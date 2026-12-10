'use client';
import { useState } from 'react';
import { authorName, type Anchor, type Comment, type Thread } from '@/lib/comments/model';
import { deleteComment, editComment, replyTo, setResolved } from '@/lib/comments/actions';
import { relativeTime } from '@/lib/time';
import { Composer } from './Composer';

type Profiles = Map<string, { displayName: string }>;

type Props = {
  thread: Thread;
  label: string;
  profiles: Profiles;
  meId: string;
  onHighlight(a: Anchor | null): void;
};

export function ThreadCard({ thread, label, profiles, meId, onHighlight }: Props) {
  const { root, replies } = thread;
  const [replying, setReplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resolved = !!root.resolvedAt;

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    try { await fn(); } catch (e) { setError((e as Error).message); }
  };

  return (
    <article
      className={`rounded-md border border-rule bg-paper p-3 text-sm ${resolved ? 'opacity-70' : ''}`}
      onMouseEnter={() => onHighlight(root.anchor)} onMouseLeave={() => onHighlight(null)}
      onFocus={() => onHighlight(root.anchor)} onBlur={() => onHighlight(null)}
    >
      <p className="text-xs text-ink-soft mb-1"><b className="text-ink">{label}</b></p>
      {root.quote && <p className="qb-text text-[14px] italic text-ink-soft border-l-2 border-rule pl-2 mb-2">{root.quote}</p>}

      <CommentBody comment={root} profiles={profiles} meId={meId} onError={setError} canDelete={replies.length === 0} />
      {replies.length > 0 && (
        <ol className="mt-2 ml-3 pl-3 border-l border-rule grid gap-2">
          {replies.map((r) => <li key={r.id}><CommentBody comment={r} profiles={profiles} meId={meId} onError={setError} canDelete /></li>)}
        </ol>
      )}

      {resolved && <p className="text-xs text-ink-faint mt-2">Resolved by {authorName(root.resolvedBy, profiles)} {root.resolvedAt ? relativeTime(root.resolvedAt) : ''}</p>}
      {error && <p role="alert" className="text-buzz text-xs mt-2">{error}</p>}

      {replying ? (
        <div className="mt-2">
          <Composer label="Reply" autoFocus onCancel={() => setReplying(false)}
            onSubmit={async (b) => { await replyTo(root, b); setReplying(false); }} />
        </div>
      ) : (
        <div className="flex flex-wrap gap-1 mt-2 -ml-2">
          {!resolved && <button type="button" className="btn btn-quiet text-[13px]" onClick={() => setReplying(true)}>Reply</button>}
          <button type="button" className="btn btn-quiet text-[13px]" onClick={() => run(() => setResolved(root.id, !resolved))}>{resolved ? 'Reopen' : 'Resolve'}</button>
        </div>
      )}
    </article>
  );
}

function CommentBody({ comment, profiles, meId, onError, canDelete }: {
  comment: Comment; profiles: Profiles; meId: string; onError(e: string | null): void; canDelete: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const mine = comment.authorId === meId;

  if (editing) {
    return <Composer label="Edit comment" initial={comment.body} submitLabel="Save" autoFocus onCancel={() => setEditing(false)}
      onSubmit={async (b) => { await editComment(comment.id, b); setEditing(false); }} />;
  }
  return (
    <div>
      <p className="text-xs">
        <b>{authorName(comment.authorId, profiles)}</b>
        <span className="text-ink-faint"> · {relativeTime(comment.createdAt)}{comment.editedAt ? ' (edited)' : ''}</span>
      </p>
      <p className="whitespace-pre-wrap break-words mt-0.5">{comment.body}</p>
      {mine && !confirming && (
        <div className="flex gap-1 -ml-2">
          <button type="button" className="btn btn-quiet text-[12px] !py-0.5" onClick={() => setEditing(true)}>Edit</button>
          {canDelete && <button type="button" className="btn btn-quiet btn-danger text-[12px] !py-0.5" onClick={() => setConfirming(true)}>Delete</button>}
        </div>
      )}
      {confirming && (
        <div className="flex items-center gap-1 text-xs mt-1">
          <span>Delete this comment?</span>
          <button type="button" className="btn btn-quiet btn-danger text-[12px] !py-0.5" onClick={async () => {
            setConfirming(false);
            try { await deleteComment(comment.id); } catch (e) { onError((e as Error).message); }
          }}>Delete</button>
          <button type="button" className="btn btn-quiet text-[12px] !py-0.5" onClick={() => setConfirming(false)}>Cancel</button>
        </div>
      )}
    </div>
  );
}
