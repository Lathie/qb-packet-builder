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
export function useLock(key: string | null, packetId: string, opts: { beforeRelease?: () => Promise<void> } = {}): UseLock {
  const [status, setStatus] = useState<LockStatus>('idle');
  const [holderId, setHolderId] = useState<string | null>(null);
  const statusRef = useRef<LockStatus>('idle');
  const keyRef = useRef(key);
  const heartbeat = useRef<ReturnType<typeof setInterval> | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const token = useRef<string | null>(null);
  const beforeRelease = useRef(opts.beforeRelease);
  useEffect(() => { beforeRelease.current = opts.beforeRelease; }, [opts.beforeRelease]);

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

  const releaseKey = useCallback(async (k: string) => {
    stopTimers();
    // Save pending work while we still hold the lock, then let go.
    try { await beforeRelease.current?.(); } catch { /* release anyway */ }
    await supabaseBrowser().rpc('release_lock', { p_key: k });
  }, [stopTimers]);

  const release = useCallback(async () => {
    const k = keyRef.current;
    const wasHeld = statusRef.current === 'held';
    set('idle');
    setHolderId(null);
    stopTimers();
    if (k && wasHeld) await releaseKey(k);
  }, [releaseKey, set, stopTimers]);

  const armIdle = useCallback(() => {
    if (idle.current) clearTimeout(idle.current);
    idle.current = setTimeout(() => { void release(); }, IDLE_MS);
  }, [release]);

  const touch = useCallback(() => {
    if (statusRef.current === 'held') armIdle();
  }, [armIdle]);

  const acquire = useCallback(async (): Promise<boolean> => {
    const k = keyRef.current;
    if (!k) return false;
    if (statusRef.current === 'held') { armIdle(); return true; }
    if (statusRef.current === 'acquiring') return false;
    set('acquiring');
    const sb = supabaseBrowser();
    const [{ data, error }, me] = await Promise.all([sb.rpc('acquire_lock', { p_key: k, p_packet: packetId }), myUserId()]);
    if (keyRef.current !== k) return false; // selection changed meanwhile
    if (error) { set('idle'); return false; }
    setHolderId(data as string);
    if (data !== me) { set('denied'); return false; }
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
