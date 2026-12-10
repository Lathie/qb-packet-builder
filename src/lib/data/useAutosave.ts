'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export type SaveState = 'saved' | 'saving' | 'error' | 'lock-lost';
export type SaveResult = 'ok' | 'denied' | 'error';
/** What flush() did: nothing to save, or the save's result. */
export type FlushResult = SaveResult | 'none';

const RETRY_MS = 5000;

/**
 * Debounced save of `value` after it changes. The initial value is never saved.
 * The value itself is what gets saved (and retried), so pass a snapshot of the user's edit.
 */
export function useAutosave<T>(
  value: T,
  save: (v: T) => Promise<SaveResult>,
  opts: { delayMs?: number } = {},
): { state: SaveState; flush(): Promise<FlushResult> } {
  const delayMs = opts.delayMs ?? 1500;
  const [state, setStateRaw] = useState<SaveState>('saved');
  const stateRef = useRef<SaveState>('saved');
  const setState = (s: SaveState) => { stateRef.current = s; setStateRaw(s); };
  // Compare against the last value seen, not a first-run flag: React may run effects twice on mount.
  const lastSeen = useRef(value);
  const pending = useRef<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(save);
  const lost = useRef(false);
  const runRef = useRef<() => Promise<FlushResult>>(async () => 'none');

  useEffect(() => { saveRef.current = save; }, [save]);

  const run = useCallback(async (): Promise<FlushResult> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (lost.current) return 'denied';
    const p = pending.current;
    if (!p) return 'none';
    pending.current = null;
    const result = await saveRef.current(p.value).catch((): SaveResult => 'error');
    if (result === 'denied') {
      lost.current = true;
      setState('lock-lost');
    } else if (result === 'error') {
      setState('error');
      // Retry the same value unless something newer is already queued.
      if (!pending.current) pending.current = p;
      if (!timer.current) timer.current = setTimeout(() => { void runRef.current(); }, RETRY_MS);
    } else if (!pending.current) {
      setState('saved');
    }
    return result;
  }, []);

  useEffect(() => { runRef.current = run; }, [run]);

  useEffect(() => {
    if (Object.is(value, lastSeen.current)) return;
    lastSeen.current = value;
    if (lost.current) return;
    pending.current = { value };
    setState('saving');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void runRef.current(); }, delayMs);
  }, [value, delayMs]);

  // On unmount, keep a scheduled retry of unsaved work alive; drop only a plain debounce
  // (the owner flushes that before releasing its lock).
  useEffect(() => () => {
    if (timer.current && stateRef.current !== 'error') clearTimeout(timer.current);
  }, []);

  return { state, flush: run };
}
