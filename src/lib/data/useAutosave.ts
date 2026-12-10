'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export type SaveState = 'saved' | 'saving' | 'error' | 'lock-lost';
export type SaveResult = 'ok' | 'denied' | 'error';

const RETRY_MS = 5000;

/** Debounced save of `value` after it changes. The initial value is never saved. */
export function useAutosave<T>(
  value: T,
  save: (v: T) => Promise<SaveResult>,
  opts: { delayMs?: number } = {},
): { state: SaveState; flush(): Promise<void> } {
  const delayMs = opts.delayMs ?? 1500;
  const [state, setState] = useState<SaveState>('saved');
  // Compare against the last value seen, not a first-run flag: React may run effects twice on mount.
  const lastSeen = useRef(value);
  const pending = useRef<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(save);
  const lost = useRef(false);

  useEffect(() => { saveRef.current = save; }, [save]);

  const run: () => Promise<void> = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    if (!p || lost.current) return;
    pending.current = null;
    const result = await saveRef.current(p.value).catch((): SaveResult => 'error');
    if (result === 'denied') {
      lost.current = true;
      setState('lock-lost');
    } else if (result === 'error') {
      setState('error');
      // Retry the same value unless something newer is already queued.
      if (!pending.current) pending.current = p;
      if (!timer.current) timer.current = setTimeout(() => { void run(); }, RETRY_MS);
    } else if (!pending.current) {
      setState('saved');
    }
  }, []);

  useEffect(() => {
    if (Object.is(value, lastSeen.current)) return;
    lastSeen.current = value;
    if (lost.current) return;
    pending.current = { value };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reflect pending change
    setState('saving');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void run(); }, delayMs);
  }, [value, delayMs, run]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return { state, flush: run };
}
