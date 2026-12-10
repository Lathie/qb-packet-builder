'use client';
import { useState } from 'react';
import { cleanBody } from '@/lib/comments/actions';

type Props = {
  label: string;
  onSubmit(body: string): Promise<void>;
  onCancel?(): void;
  initial?: string;
  submitLabel?: string;
  autoFocus?: boolean;
  placeholder?: string;
};

/** Plain-text comment box. ⌘/Ctrl+Enter posts, Esc cancels. */
export function Composer({ label, onSubmit, onCancel, initial = '', submitLabel = 'Post', autoFocus, placeholder }: Props) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const body = cleanBody(text);

  async function submit() {
    if (!body || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(body);
      setText('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <textarea
        aria-label={label} rows={2} autoFocus={autoFocus} placeholder={placeholder}
        className="input text-sm resize-y min-h-[2.6rem]"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void submit(); }
          if (e.key === 'Escape' && onCancel) { e.preventDefault(); onCancel(); }
        }}
      />
      {error && <p role="alert" className="text-buzz text-xs mt-1">{error}</p>}
      <div className="flex justify-end gap-1.5 mt-1.5">
        {onCancel && <button type="button" className="btn btn-quiet text-[13px]" onClick={onCancel}>Cancel</button>}
        <button type="button" className="btn btn-primary text-[13px]" disabled={!body || busy} onClick={() => void submit()}>{submitLabel}</button>
      </div>
    </div>
  );
}
