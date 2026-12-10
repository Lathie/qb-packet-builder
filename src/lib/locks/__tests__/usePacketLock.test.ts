import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('@/lib/supabase/browser', () => ({ supabaseBrowser: () => ({ rpc, auth: { getSession: async () => ({ data: { session: null } }) } }) }));
vi.mock('@/lib/data/packets', () => ({ myUserId: async () => 'me' }));

import { usePacketLock } from '@/lib/locks/usePacketLock';

let holder = 'me';
beforeEach(() => {
  vi.useFakeTimers();
  holder = 'me';
  rpc.mockReset();
  rpc.mockImplementation(async (name: string) => (name === 'acquire_lock' ? { data: holder, error: null } : { data: true, error: null }));
});
afterEach(() => vi.useRealTimers());
const calls = (name: string) => rpc.mock.calls.filter((c) => c[0] === name);

test('a drop before the lock arrives waits for it, moves, then lets go', async () => {
  let grant!: (v: { data: string; error: null }) => void;
  rpc.mockImplementation((name: string) =>
    name === 'acquire_lock' ? new Promise((r) => { grant = r; }) : Promise.resolve({ data: true, error: null }));
  const { result } = renderHook(() => usePacketLock('p1'));
  const move = vi.fn(async () => {});
  let finished!: Promise<void>;
  act(() => { void result.current.drag.start(); finished = result.current.drag.finish(move); });
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(move).not.toHaveBeenCalled();
  await act(async () => { grant({ data: 'me', error: null }); await finished; });
  expect(move).toHaveBeenCalledTimes(1);
  expect(calls('release_lock')).toHaveLength(1);
  expect(result.current.lock.status).toBe('idle');
});

test('a refused drag never moves', async () => {
  holder = 'bob';
  const { result } = renderHook(() => usePacketLock('p1'));
  const move = vi.fn(async () => {});
  let ok!: boolean;
  await act(async () => { ok = await result.current.drag.start(); await result.current.drag.finish(move); });
  expect(ok).toBe(false);
  expect(move).not.toHaveBeenCalled();
});

test('dragging while editing the header keeps the header lock', async () => {
  const { result } = renderHook(() => usePacketLock('p1'));
  await act(async () => { await result.current.header.acquire(); });
  await act(async () => { await result.current.drag.start(); await result.current.drag.finish(async () => {}); });
  expect(calls('release_lock')).toHaveLength(0);
  expect(result.current.lock.status).toBe('held');
});

test('opening the header mid-drag keeps the lock after the drop', async () => {
  const { result } = renderHook(() => usePacketLock('p1'));
  await act(async () => { await result.current.drag.start(); });
  await act(async () => { await result.current.header.acquire(); });
  await act(async () => { await result.current.drag.finish(async () => {}); });
  expect(calls('release_lock')).toHaveLength(0);
  expect(result.current.lock.status).toBe('held');
});

test('closing the header mid-drag lets go only after the drop', async () => {
  const { result } = renderHook(() => usePacketLock('p1'));
  await act(async () => { await result.current.header.acquire(); });
  await act(async () => { await result.current.drag.start(); });
  await act(async () => { await result.current.header.release(); });
  expect(calls('release_lock')).toHaveLength(0);
  await act(async () => { await result.current.drag.finish(async () => {}); });
  expect(calls('release_lock')).toHaveLength(1);
});

test('the header registers its save and reload', async () => {
  const flush = vi.fn(async () => true);
  const reload = vi.fn(async () => {});
  const { result } = renderHook(() => usePacketLock('p1'));
  act(() => result.current.header.register({ flush, reload }));
  await act(async () => { await result.current.header.acquire(); });
  expect(reload).toHaveBeenCalledTimes(1);
  await act(async () => { await result.current.header.release(); });
  expect(flush).toHaveBeenCalledTimes(1);
});

test('header and drag controls stay the same object while the lock changes', async () => {
  const { result } = renderHook(() => usePacketLock('p1'));
  const { header, drag } = result.current;
  await act(async () => { await result.current.header.acquire(); });
  expect(result.current.header).toBe(header);
  expect(result.current.drag).toBe(drag);
});
