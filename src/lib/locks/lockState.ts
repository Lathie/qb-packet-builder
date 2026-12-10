import type { LockRow } from '@/lib/data/usePacket';

export const STALE_MS = 90_000; // matches the database's 90-second window
export const HEARTBEAT_MS = 20_000;
export const IDLE_MS = 600_000;

export const itemKey = (id: string) => `item:${id}`;
export const packetKey = (id: string) => `packet:${id}`;

export function isFresh(lock: LockRow, now: number): boolean {
  return now - Date.parse(lock.heartbeatAt) < STALE_MS;
}

/** userId of the fresh holder of `key`, or null. */
export function lockHolder(locks: LockRow[], key: string, now: number): string | null {
  const l = locks.find((x) => x.lockKey === key);
  return l && isFresh(l, now) ? l.userId : null;
}
