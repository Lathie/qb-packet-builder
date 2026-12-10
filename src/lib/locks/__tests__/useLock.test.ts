import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('@/lib/supabase/browser', () => ({ supabaseBrowser: () => ({ rpc, auth: { getSession: async () => ({ data: { session: null } }) } }) }));
vi.mock('@/lib/data/packets', () => ({ myUserId: async () => 'me' }));

import { useLock } from '@/lib/locks/useLock';

let heartbeatOk = true;
let holder = 'me';
beforeEach(() => {
  vi.useFakeTimers();
  heartbeatOk = true;
  holder = 'me';
  rpc.mockReset();
  rpc.mockImplementation(async (name: string) => {
    if (name === 'acquire_lock') return { data: holder, error: null };
    if (name === 'heartbeat_lock') return { data: heartbeatOk, error: null };
    return { data: null, error: null };
  });
});
afterEach(() => vi.useRealTimers());

async function acquired() {
  const hook = renderHook(() => useLock('item:1', 'p1'));
  await act(async () => { await hook.result.current.acquire(); });
  return hook;
}
const calls = (name: string) => rpc.mock.calls.filter((c) => c[0] === name);

test('acquire returning my id → held', async () => {
  const { result } = await acquired();
  expect(result.current.status).toBe('held');
  expect(calls('acquire_lock')[0][1]).toEqual({ p_key: 'item:1', p_packet: 'p1' });
});

test('acquire returning another id → denied with holder', async () => {
  holder = 'bob';
  const { result } = await acquired();
  expect(result.current.status).toBe('denied');
  expect(result.current.holderId).toBe('bob');
});

test('heartbeats every 20 s while held', async () => {
  await acquired();
  await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
  expect(calls('heartbeat_lock')).toHaveLength(1);
});

test('useLock reports lost', async () => {
  const { result } = await acquired();
  heartbeatOk = false;
  await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
  expect(result.current.status).toBe('lost');
});

test('releases after 10 minutes without typing', async () => {
  const { result } = await acquired();
  await act(async () => { await vi.advanceTimersByTimeAsync(600_000); });
  expect(calls('release_lock')).toHaveLength(1);
  expect(result.current.status).toBe('idle');
});

test('touch postpones the idle release', async () => {
  const { result } = await acquired();
  await act(async () => { await vi.advanceTimersByTimeAsync(500_000); });
  act(() => result.current.touch());
  await act(async () => { await vi.advanceTimersByTimeAsync(500_000); });
  expect(calls('release_lock')).toHaveLength(0);
  await act(async () => { await vi.advanceTimersByTimeAsync(100_000); });
  expect(calls('release_lock')).toHaveLength(1);
});

test('unmount releases a held lock', async () => {
  const hook = await acquired();
  hook.unmount();
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(calls('release_lock')).toHaveLength(1);
});

test('release stops heartbeats', async () => {
  const { result } = await acquired();
  await act(async () => { await result.current.release(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(calls('heartbeat_lock')).toHaveLength(0);
  expect(result.current.status).toBe('idle');
});

test('beforeRelease runs before release_lock on unmount', async () => {
  const order: string[] = [];
  rpc.mockImplementation(async (name: string) => {
    order.push(name);
    if (name === 'acquire_lock') return { data: 'me', error: null };
    return { data: true, error: null };
  });
  const beforeRelease = vi.fn(async () => { order.push('beforeRelease'); });
  const hook = renderHook(() => useLock('item:1', 'p1', { beforeRelease }));
  await act(async () => { await hook.result.current.acquire(); });
  hook.unmount();
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(order).toEqual(['acquire_lock', 'beforeRelease', 'release_lock']);
});

test('beforeRelease runs before the idle release', async () => {
  const beforeRelease = vi.fn(async () => {});
  const hook = renderHook(() => useLock('item:1', 'p1', { beforeRelease }));
  await act(async () => { await hook.result.current.acquire(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(600_000); });
  expect(beforeRelease).toHaveBeenCalledTimes(1);
});

test('unmount while acquire is in flight releases the late lock and never heartbeats', async () => {
  let resolveAcquire!: (v: { data: string; error: null }) => void;
  rpc.mockImplementation((name: string) => {
    if (name === 'acquire_lock') return new Promise((r) => { resolveAcquire = r; });
    return Promise.resolve({ data: true, error: null });
  });
  const hook = renderHook(() => useLock('item:1', 'p1'));
  let acquired: Promise<boolean>;
  act(() => { acquired = hook.result.current.acquire(); });
  hook.unmount();
  await act(async () => { resolveAcquire({ data: 'me', error: null }); await acquired; });
  expect(await acquired!).toBe(false);
  expect(calls('release_lock')).toHaveLength(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(700_000); });
  expect(calls('heartbeat_lock')).toHaveLength(0);
  expect(calls('release_lock')).toHaveLength(1);
});

test('release keeps the lock when saving first fails', async () => {
  const beforeRelease = vi.fn(async () => false);
  const hook = renderHook(() => useLock('item:1', 'p1', { beforeRelease }));
  await act(async () => { await hook.result.current.acquire(); });
  await act(async () => { await hook.result.current.release(); });
  expect(calls('release_lock')).toHaveLength(0);
  expect(hook.result.current.status).toBe('held');
});

test('idle release is postponed when saving first fails', async () => {
  const beforeRelease = vi.fn(async () => false);
  const hook = renderHook(() => useLock('item:1', 'p1', { beforeRelease }));
  await act(async () => { await hook.result.current.acquire(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(600_000); });
  expect(calls('release_lock')).toHaveLength(0);
  expect(hook.result.current.status).toBe('held');
});

test('release while acquire is in flight hands back the late lock and never heartbeats', async () => {
  let resolveAcquire!: (v: { data: string; error: null }) => void;
  rpc.mockImplementation((name: string) => {
    if (name === 'acquire_lock') return new Promise((r) => { resolveAcquire = r; });
    return Promise.resolve({ data: true, error: null });
  });
  const hook = renderHook(() => useLock('item:1', 'p1'));
  let acquired: Promise<boolean>;
  act(() => { acquired = hook.result.current.acquire(); });
  await act(async () => { await hook.result.current.release(); });
  await act(async () => { resolveAcquire({ data: 'me', error: null }); await acquired; });
  expect(await acquired!).toBe(false);
  expect(hook.result.current.status).toBe('idle');
  expect(calls('release_lock')).toHaveLength(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(700_000); });
  expect(calls('heartbeat_lock')).toHaveLength(0);
});

test('afterAcquire runs before the lock reports held', async () => {
  let finish!: () => void;
  const afterAcquire = vi.fn(() => new Promise<void>((r) => { finish = r; }));
  const hook = renderHook(() => useLock('item:1', 'p1', { afterAcquire }));
  let acquired: Promise<boolean>;
  act(() => { acquired = hook.result.current.acquire(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(afterAcquire).toHaveBeenCalledTimes(1);
  expect(hook.result.current.status).toBe('acquiring');
  await act(async () => { finish(); await acquired; });
  expect(hook.result.current.status).toBe('held');
});

test('heartbeats at once when the tab becomes visible again', async () => {
  await acquired();
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(0); });
  expect(calls('heartbeat_lock')).toHaveLength(1);
});
