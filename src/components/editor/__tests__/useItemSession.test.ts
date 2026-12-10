import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';

let serverContent: unknown = { v: 'server' };
const rpc = vi.fn(async (name: string) => (name === 'acquire_lock' ? { data: 'me', error: null } : { data: true, error: null }));
vi.mock('@/lib/supabase/browser', () => ({
  supabaseBrowser: () => ({
    rpc,
    auth: { getSession: async () => ({ data: { session: null } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { content: serverContent }, error: null }) }) }) }),
  }),
}));
vi.mock('@/lib/data/packets', () => ({ myUserId: async () => 'me' }));

import { useItemSession } from '@/components/editor/useItemSession';
import type { PacketItem } from '@/lib/model/types';

beforeEach(() => { serverContent = { v: 'server' }; rpc.mockClear(); });

test('taking the lock re-reads the latest saved copy before editing', async () => {
  // Realtime last delivered an older copy; the previous editor's final save is newer.
  const item = { id: 'i1', packetId: 'p1', kind: 'note', section: 'tossups', position: 1, content: { v: 'stale' } } as unknown as PacketItem & { content: { v: string } };
  const { result } = renderHook(() => useItemSession<{ v: string }>(item));
  expect(result.current.draft).toEqual({ v: 'stale' });
  await act(async () => { await result.current.activate(); });
  expect(result.current.editable).toBe(true);
  expect(result.current.draft).toEqual({ v: 'server' });
});
