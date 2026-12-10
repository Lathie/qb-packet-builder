'use client';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { packetKey } from './lockState';
import { useLock, type UseLock } from './useLock';

type HeaderHooks = { flush(): Promise<boolean>; reload(): Promise<void> };

export type PacketLock = {
  lock: UseLock;
  header: {
    acquire(): Promise<boolean>;
    release(): Promise<void>;
    /** The header editor's save-before-release and re-read-after-acquire. Returns an unregister. */
    register(hooks: HeaderHooks): () => void;
  };
  drag: {
    /** Ask for the lock when a drag starts; false = someone else has it. */
    start(): Promise<boolean>;
    /** On drop: wait for the lock asked for at start, run the move if granted, then let go unless the header needs it. */
    finish(move: () => Promise<void>): Promise<void>;
  };
};

/**
 * The one lock on 'packet:<id>', shared by the header editor and drag-to-reorder.
 * The database holds a single row per key, so two hooks on the same key would release each other's lock.
 */
export function usePacketLock(packetId: string): PacketLock {
  const headerHooks = useRef<HeaderHooks | null>(null);
  const lock = useLock(packetKey(packetId), packetId, {
    beforeRelease: async () => (headerHooks.current ? headerHooks.current.flush() : true),
    afterAcquire: async () => { await headerHooks.current?.reload(); },
  });
  const lockRef = useRef(lock);
  useEffect(() => { lockRef.current = lock; }, [lock]);

  const headerWants = useRef(false);
  const dragging = useRef<Promise<boolean> | null>(null);

  // An idle release or a lost lock ends the header's claim too.
  useEffect(() => { if (lock.status !== 'held' && lock.status !== 'acquiring') headerWants.current = false; }, [lock.status]);

  const headerAcquire = useCallback(async () => {
    const ok = await lockRef.current.acquire();
    if (ok) headerWants.current = true;
    return ok;
  }, []);
  const headerRelease = useCallback(async () => {
    headerWants.current = false;
    if (!dragging.current) await lockRef.current.release();
  }, []);
  const register = useCallback((hooks: HeaderHooks) => {
    headerHooks.current = hooks;
    return () => { if (headerHooks.current === hooks) headerHooks.current = null; };
  }, []);

  const start = useCallback(() => {
    const p = lockRef.current.acquire();
    dragging.current = p;
    return p;
  }, []);
  const finish = useCallback(async (move: () => Promise<void>) => {
    const pending = dragging.current;
    try {
      if (pending && (await pending)) await move();
    } finally {
      dragging.current = null;
      if (!headerWants.current) await lockRef.current.release();
    }
  }, []);

  // header and drag keep their identity across lock status changes (effects depend on them).
  const header = useMemo(() => ({ acquire: headerAcquire, release: headerRelease, register }), [headerAcquire, headerRelease, register]);
  const drag = useMemo(() => ({ start, finish }), [start, finish]);
  return useMemo(() => ({ lock, header, drag }), [lock, header, drag]);
}
