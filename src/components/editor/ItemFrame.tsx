'use client';
import { useState } from 'react';
import type { SaveState } from '@/lib/data/useAutosave';
import type { UseLock } from '@/lib/locks/useLock';
import { FormatToolbar } from '@/components/RichTextField';
import { Modal } from '@/components/AccountMenu';
import { LockBadge } from './LockBadge';

const SAVE_TEXT: Record<SaveState, string> = {
  saved: 'Saved',
  saving: 'Saving…',
  error: 'Not saved — retrying',
  'lock-lost': 'Not saved',
};

export function SaveStatus({ state }: { state: SaveState }) {
  return (
    <span role="status" aria-live="polite" className={`text-sm ${state === 'saved' ? 'text-ink-faint' : state === 'saving' ? 'text-ink-soft' : 'text-buzz font-bold'}`}>
      {SAVE_TEXT[state]}
    </span>
  );
}

type Props = {
  title: string;
  lock: UseLock;
  lockLost: boolean;
  saveState: SaveState;
  /** Fresh holder from the realtime lock list (someone else), if any. */
  otherHolderName: string | null;
  onStart(): void;
  onDone(): void;
  onDelete?(): Promise<string | null>;
  deleteNoun: string;
  children: React.ReactNode;
};

/** Header bar, lock/lost banners and formatting toolbar around one item's fields. */
export function ItemFrame({ title, lock, lockLost, saveState, otherHolderName, onStart, onDone, onDelete, deleteNoun, children }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const held = lock.status === 'held' && !lockLost;

  return (
    <div className="mx-auto max-w-[760px]">
      <div className="sticky top-0 z-20 -mx-5 px-5 pt-1 pb-3 mb-3 bg-desk border-b border-rule">
        <div className="flex flex-wrap items-center gap-3 mb-2">
          <h2 className="text-lg font-bold mr-auto">{title}</h2>
          {otherHolderName && !held && <LockBadge name={otherHolderName} />}
          {held && <SaveStatus state={saveState} />}
          {held ? (
            <button className="btn" onClick={onDone}>Done</button>
          ) : !otherHolderName && !lockLost ? (
            <button className="btn btn-primary" onClick={onStart}>Start editing</button>
          ) : null}
          {onDelete && <button className="btn btn-quiet btn-danger" disabled={!!otherHolderName && !held} onClick={() => setConfirming(true)}>Delete</button>}
        </div>
        <FormatToolbar />
      </div>

      {lockLost && (
        <div role="alert" className="mb-4 rounded-md border border-buzz bg-buzz-soft p-3 text-sm">
          <b>Not saved — someone else has this question now.</b> Copy your text before leaving; your last changes are still shown below.
        </div>
      )}
      {!lockLost && otherHolderName && !held && (
        <p className="mb-4 text-sm text-ink-soft">{otherHolderName} is editing this. You’ll see their changes as they save; you can edit once they’re done.</p>
      )}
      {lock.status === 'denied' && !otherHolderName && (
        <p className="mb-4 text-sm text-ink-soft">Someone else just started editing this.</p>
      )}
      {error && <p role="alert" className="mb-4 text-buzz text-sm">{error}</p>}

      {children}

      {confirming && onDelete && (
        <Modal title={`Delete this ${deleteNoun}?`} onClose={() => setConfirming(false)}>
          <p className="mb-5">It’s removed from the packet for everyone. This can’t be undone.</p>
          <div className="flex justify-end gap-2">
            <button className="btn" onClick={() => setConfirming(false)}>Cancel</button>
            <button className="btn btn-primary !bg-buzz !border-buzz" onClick={async () => {
              setConfirming(false);
              setError(await onDelete());
            }}>Delete {deleteNoun}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
