'use client';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

/**
 * Subscribe to a realtime channel as the signed-in user. Joining before the session is attached
 * subscribes as anon, which row-level security filters down to nothing. Each call uses a unique topic,
 * since reusing one can hand back a channel that is still being torn down (React StrictMode).
 * `onSubscribed` runs on every (re)subscribe — load data there so nothing is missed. Returns an unsubscribe.
 */
export function subscribeAuthed(
  sb: SupabaseClient,
  name: string,
  configure: (ch: RealtimeChannel) => RealtimeChannel,
  onSubscribed: () => void,
): () => void {
  let cancelled = false;
  let channel: RealtimeChannel | null = null;
  void (async () => {
    const { data: { session } } = await sb.auth.getSession();
    if (cancelled) return;
    await sb.realtime.setAuth(session?.access_token ?? null);
    if (cancelled) return;
    channel = configure(sb.channel(`${name}-${crypto.randomUUID()}`)).subscribe((status) => {
      if (status === 'SUBSCRIBED' && !cancelled) onSubscribed();
    });
  })();
  return () => {
    cancelled = true;
    if (channel) void sb.removeChannel(channel);
  };
}
