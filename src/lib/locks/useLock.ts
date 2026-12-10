'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { myUserId } from '@/lib/data/packets';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabase/env';
import { HEARTBEAT_MS, IDLE_MS } from './lockState';

export type LockStatus = 'idle' | 'acquiring' | 'held' | 'denied' | 'lost';

export type UseLock = {
  status: LockStatus;
  holderId: string | null;
  acquire(): Promise<boolean>;
  release(): Promise<void>;
  touch(): void;
};

/**
 * Acquire / heartbeat / idle-release for one lock key.
 * The database is the authority (RLS refuses writes without a fresh lock); this hook keeps the lock alive
 * while you work and lets it go when you leave or stop typing for 10 minutes.
 */
export type UseLockOptions = {
  /** Save pending work before letting go; false keeps the lock. */
  beforeRelease?: () => Promise<boolean | void>;
  /** Runs once the database grants the lock, before it reports 'held' (e.g. re-read the latest copy). */
  afterAcquire?: () => Promise<void>;
};

export function useLock(key: string | null, packetId: string, opts: UseLockOptions = {}): UseLock {
  const [status, setStatus] = useState<LockStatus>('idle');
  const [holderId, setHolderId] = useState<string | null>(null);
  const statusRef = useRef<LockStatus>('idle');
  const keyRef = useRef(key);
  const heartbeat = useRef<ReturnType<typeof setInterval> | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const token = useRef<string | null>(null);
  // Bumped whenever the key changes or the component unmounts; an acquire that started in an
  // older generation must hand back whatever it got instead of becoming a ghost lock.
  const generation = useRef(0);
  const beforeRelease = useRef(opts.beforeRelease);
  useEffect(() => { beforeRelease.current = opts.beforeRelease; }, [opts.beforeRelease]);
  const afterAcquire = useRef(opts.afterAcquire);
  useEffect(() => { afterAcquire.current = opts.afterAcquire; }, [opts.afterAcquire]);

  const set = useCallback((s: LockStatus) => {
    statusRef.current = s;
    setStatus(s);
  }, []);

  const stopTimers = useCallback(() => {
    if (heartbeat.current) clearInterval(heartbeat.current);
    if (idle.current) clearTimeout(idle.current);
    heartbeat.current = null;
    idle.current = null;
  }, []);

  /** Save pending work while we still hold the lock. false = the save failed, so keep the lock. */
  const saveFirst = useCallback(async (): Promise<boolean> => {
    try { return (await beforeRelease.current?.()) !== false; } catch { return false; }
  }, []);

  /** Unmount / key change: save if possible, and let go unless unsaved work is still being retried. */
  const releaseKey = useCallback(async (k: string) => {
    stopTimers();
    if (!(await saveFirst())) return; // the lock goes stale in 90 s; the retry saves meanwhile
    await supabaseBrowser().rpc('release_lock', { p_key: k });
  }, [saveFirst, stopTimers]);

  const releaseRef = useRef<() => Promise<void>>(async () => {});
  const armIdle = useCallback(() => {
    if (idle.current) clearTimeout(idle.current);
    idle.current = setTimeout(() => { void releaseRef.current(); }, IDLE_MS);
  }, []);

  const release = useCallback(async () => {
    const k = keyRef.current;
    if (!k || statusRef.current !== 'held') {
      // Still waiting on acquire: make that acquire hand the lock back when it lands.
      if (statusRef.current === 'acquiring') generation.current += 1;
      set('idle');
      setHolderId(null);
      stopTimers();
      return;
    }
    if (!(await saveFirst()) && keyRef.current === k && statusRef.current === 'held') {
      armIdle(); // keep the lock (and the user's text) until the save goes through
      return;
    }
    set('idle');
    setHolderId(null);
    stopTimers();
    await supabaseBrowser().rpc('release_lock', { p_key: k });
  }, [armIdle, saveFirst, set, stopTimers]);
  useEffect(() => { releaseRef.current = release; }, [release]);

  const touch = useCallback(() => {
    if (statusRef.current === 'held') armIdle();
  }, [armIdle]);

  const acquire = useCallback(async (): Promise<boolean> => {
    const k = keyRef.current;
    if (!k) return false;
    if (statusRef.current === 'held') { armIdle(); return true; }
    if (statusRef.current === 'acquiring') return false;
    set('acquiring');
    const gen = generation.current;
    const sb = supabaseBrowser();
    const [{ data, error }, me] = await Promise.all([sb.rpc('acquire_lock', { p_key: k, p_packet: packetId }), myUserId()]);
    if (generation.current !== gen) {
      // Unmounted, switched keys or released while waiting: give back a lock we just got.
      if (!error && data === me) await sb.rpc('release_lock', { p_key: k });
      return false;
    }
    if (error) { set('idle'); return false; }
    setHolderId(data as string);
    if (data !== me) { set('denied'); return false; }
    try { await afterAcquire.current?.(); } catch { /* keep going with the copy we have */ }
    if (generation.current !== gen) {
      await sb.rpc('release_lock', { p_key: k });
      return false;
    }
    set('held');
    stopTimers();
    const rememberToken = async () => { token.current = (await sb.auth.getSession()).data.session?.access_token ?? null; };
    void rememberToken();
    heartbeat.current = setInterval(async () => {
      void rememberToken();
      const { data: ok, error: hbError } = await supabaseBrowser().rpc('heartbeat_lock', { p_key: k });
      // A network blip is not a lost lock; a definite "no" is.
      if (!hbError && ok === false && keyRef.current === k) {
        stopTimers();
        set('lost');
      }
    }, HEARTBEAT_MS);
    armIdle();
    return true;
  }, [armIdle, packetId, set, stopTimers]);

  // Key change or unmount: let go of the old key.
  useEffect(() => {
    keyRef.current = key;
    return () => {
      generation.current += 1;
      const wasHeld = statusRef.current === 'held';
      statusRef.current = 'idle';
      if (key && wasHeld) void releaseKey(key);
      else stopTimers();
    };
  }, [key, releaseKey, stopTimers]);

  // Reset visible state when the key changes.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset per key
    setStatus('idle');
    setHolderId(null);
  }, [key]);

  // Background tabs get their timers throttled; heartbeat as soon as the tab is visible again.
  useEffect(() => {
    const onVisible = async () => {
      const k = keyRef.current;
      if (document.visibilityState !== 'visible' || !k || statusRef.current !== 'held') return;
      const { data: ok, error } = await supabaseBrowser().rpc('heartbeat_lock', { p_key: k });
      if (!error && ok === false && keyRef.current === k && statusRef.current === 'held') {
        stopTimers();
        set('lost');
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [set, stopTimers]);

  // Closing the tab: best-effort release that survives page unload.
  useEffect(() => {
    const onHide = () => {
      const k = keyRef.current;
      if (!k || statusRef.current !== 'held' || !token.current) return;
      void fetch(`${SUPABASE_URL}/rest/v1/rpc/release_lock`, {
        method: 'POST',
        keepalive: true,
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token.current}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_key: k }),
      });
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, []);

  return { status, holderId, acquire, release, touch };
}
