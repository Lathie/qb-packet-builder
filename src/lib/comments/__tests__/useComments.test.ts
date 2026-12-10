import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

let result: { data: unknown; error: { message: string } | null } = { data: null, error: { message: 'network down' } };
let resubscribe: () => void = () => {};
vi.mock('@/lib/supabase/browser', () => ({
  supabaseBrowser: () => ({ from: () => ({ select: () => ({ eq: async () => result }) }) }),
}));
vi.mock('@/lib/supabase/realtime', () => ({
  subscribeAuthed: (_sb: unknown, _n: string, _c: unknown, onSubscribed: () => void) => { resubscribe = onSubscribed; onSubscribed(); return () => {}; },
}));

import { useComments } from '@/lib/comments/useComments';

test('a failed load is reported, and a later successful load clears it', async () => {
  const { result: hook } = renderHook(() => useComments('p'));
  await waitFor(() => expect(hook.current.error).toBe('Couldn’t load comments: network down'));
  result = { data: [], error: null };
  await act(async () => { resubscribe(); });
  await waitFor(() => expect(hook.current.error).toBeNull());
});
