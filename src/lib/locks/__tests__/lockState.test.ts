import { expect, test } from 'vitest';
import { isFresh, itemKey, lockHolder, packetKey } from '@/lib/locks/lockState';

const t0 = Date.parse('2026-12-10T12:00:00Z');
const lock = (userId: string, secondsAgo: number, key = 'item:1') =>
  ({ lockKey: key, packetId: 'p', userId, heartbeatAt: new Date(t0 - secondsAgo * 1000).toISOString() });

test('fresh at 89 s', () => expect(isFresh(lock('a', 89), t0)).toBe(true));
test('stale at 91 s', () => expect(isFresh(lock('a', 91), t0)).toBe(false));
test('lockHolder returns fresh holder', () => expect(lockHolder([lock('a', 5)], 'item:1', t0)).toBe('a'));
test('lockHolder ignores stale locks', () => expect(lockHolder([lock('a', 120)], 'item:1', t0)).toBeNull());
test('lockHolder ignores other keys', () => expect(lockHolder([lock('a', 5, 'item:2')], 'item:1', t0)).toBeNull());
test('keys', () => { expect(itemKey('x')).toBe('item:x'); expect(packetKey('y')).toBe('packet:y'); });
