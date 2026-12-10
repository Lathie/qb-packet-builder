import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useAutosave } from '@/lib/data/useAutosave';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(result: 'ok' | 'denied' | 'error' = 'ok') {
  const save = vi.fn(async (_v: string) => result);
  const hook = renderHook(({ v }) => useAutosave(v, save), { initialProps: { v: 'a' } });
  return { save, hook };
}

test('does not save the initial value', async () => {
  const { save } = setup();
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(save).not.toHaveBeenCalled();
});

test('saves once 1500 ms after a change', async () => {
  const { save, hook } = setup();
  hook.rerender({ v: 'b' });
  await act(async () => { await vi.advanceTimersByTimeAsync(1499); });
  expect(save).not.toHaveBeenCalled();
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(save).toHaveBeenCalledWith('b');
  expect(hook.result.current.state).toBe('saved');
});

test('rapid changes coalesce into one save of the last value', async () => {
  const { save, hook } = setup();
  hook.rerender({ v: 'b' });
  await act(async () => { await vi.advanceTimersByTimeAsync(500); });
  hook.rerender({ v: 'c' });
  await act(async () => { await vi.advanceTimersByTimeAsync(500); });
  hook.rerender({ v: 'd' });
  await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
  expect(save).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledWith('d');
});

test('shows saving while a change is pending', () => {
  const { hook } = setup();
  hook.rerender({ v: 'b' });
  expect(hook.result.current.state).toBe('saving');
});

test('denied → lock-lost', async () => {
  const { hook } = setup('denied');
  hook.rerender({ v: 'b' });
  await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
  expect(hook.result.current.state).toBe('lock-lost');
});

test('error → error, retried on the next change', async () => {
  const { save, hook } = setup('error');
  hook.rerender({ v: 'b' });
  await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
  expect(hook.result.current.state).toBe('error');
  hook.rerender({ v: 'c' });
  await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
  expect(save).toHaveBeenCalledTimes(2);
});

test('flush saves immediately', async () => {
  const { save, hook } = setup();
  hook.rerender({ v: 'b' });
  await act(async () => { await hook.result.current.flush(); });
  expect(save).toHaveBeenCalledWith('b');
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(save).toHaveBeenCalledTimes(1);
});

test('flush with nothing pending does nothing', async () => {
  const { save, hook } = setup();
  await act(async () => { await hook.result.current.flush(); });
  expect(save).not.toHaveBeenCalled();
});

test('error retries automatically after 5 s', async () => {
  let result: 'error' | 'ok' = 'error';
  const save = vi.fn(async () => result);
  const hook = renderHook(({ v }) => useAutosave(v, save), { initialProps: { v: 'a' } });
  hook.rerender({ v: 'b' });
  await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
  expect(hook.result.current.state).toBe('error');
  result = 'ok';
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(save).toHaveBeenCalledTimes(2);
  expect(save).toHaveBeenLastCalledWith('b');
  expect(hook.result.current.state).toBe('saved');
});

test('strict-mode double effects do not trigger a save on mount', async () => {
  const save = vi.fn(async () => 'ok' as const);
  renderHook(({ v }) => useAutosave(v, save), { initialProps: { v: 0 }, reactStrictMode: true });
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(save).not.toHaveBeenCalled();
});

test('strict mode still saves real changes', async () => {
  const save = vi.fn(async () => 'ok' as const);
  const hook = renderHook(({ v }) => useAutosave(v, save), { initialProps: { v: 0 }, reactStrictMode: true });
  hook.rerender({ v: 1 });
  await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
  expect(save).toHaveBeenCalledTimes(1);
});

test('flush reports the save result', async () => {
  const save = vi.fn(async () => 'error' as const);
  const hook = renderHook(({ v }) => useAutosave(v, save), { initialProps: { v: 'a' } });
  await act(async () => { expect(await hook.result.current.flush()).toBe('none'); });
  hook.rerender({ v: 'b' });
  await act(async () => { expect(await hook.result.current.flush()).toBe('error'); });
});

test('a failed save is retried with the value that failed', async () => {
  const seen: string[] = [];
  let ok = false;
  const save = vi.fn(async (v: string) => { seen.push(v); return ok ? 'ok' as const : 'error' as const; });
  const hook = renderHook(({ v }) => useAutosave(v, save), { initialProps: { v: 'a' } });
  hook.rerender({ v: 'typed' });
  await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
  ok = true;
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(seen).toEqual(['typed', 'typed']);
});
