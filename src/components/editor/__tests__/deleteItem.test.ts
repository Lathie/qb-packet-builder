import { beforeEach, expect, test, vi } from 'vitest';

let deleteResult: { data: { id: string }[] | null; error: { message: string } | null };
const rpc = vi.fn(async () => ({ data: null, error: null }));
vi.mock('@/lib/supabase/browser', () => ({
  supabaseBrowser: () => ({
    rpc,
    from: () => ({ delete: () => ({ eq: () => ({ select: async () => deleteResult }) }) }),
  }),
}));

import { deleteItem } from '@/components/editor/deleteItem';

const session = (status: 'idle' | 'held') => ({
  lock: { status, release: vi.fn(async () => {}) },
  activate: vi.fn(async () => true),
});

beforeEach(() => { rpc.mockClear(); deleteResult = { data: [{ id: 'i1' }], error: null }; });

test('releases through the lock hook, never behind its back', async () => {
  const s = session('idle');
  expect(await deleteItem('i1', s)).toBeNull();
  expect(s.lock.release).toHaveBeenCalledTimes(1);
  expect(rpc).not.toHaveBeenCalled();
});

test('a failed delete keeps a lock you were already editing with', async () => {
  deleteResult = { data: null, error: { message: 'network down' } };
  const s = session('held');
  expect(await deleteItem('i1', s)).toBe('network down');
  expect(s.lock.release).not.toHaveBeenCalled();
});

test('a failed delete gives back a lock taken just for the delete', async () => {
  deleteResult = { data: null, error: { message: 'network down' } };
  const s = session('idle');
  expect(await deleteItem('i1', s)).toBe('network down');
  expect(s.lock.release).toHaveBeenCalledTimes(1);
});

test('refused when someone else holds it', async () => {
  const s = { ...session('idle'), activate: vi.fn(async () => false) };
  expect(await deleteItem('i1', s)).toMatch(/Someone else/);
  expect(s.lock.release).not.toHaveBeenCalled();
});
