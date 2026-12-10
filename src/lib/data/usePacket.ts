'use client';
import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/browser';
import type { Packet, PacketItem, Section } from '@/lib/model/types';
import { itemFromRow, packetFromRow, type ItemRow, type PacketRow } from './mappers';

export type LockRow = { lockKey: string; packetId: string; userId: string; heartbeatAt: string };
export type Profiles = Map<string, { displayName: string; username: string }>;

type Change<T> = { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; new?: T; old?: Partial<T> };

/** Apply one realtime change to a list. Unknown ids on UPDATE are appended; unknown DELETEs are ignored. */
export function applyChange<T>(list: T[], ev: Change<T>, keyOf: (x: Partial<T>) => unknown = (x) => (x as { id?: unknown }).id): T[] {
  if (ev.eventType === 'DELETE') {
    const k = ev.old ? keyOf(ev.old) : undefined;
    return list.some((x) => keyOf(x) === k) ? list.filter((x) => keyOf(x) !== k) : list;
  }
  if (!ev.new) return list;
  const k = keyOf(ev.new);
  const i = list.findIndex((x) => keyOf(x) === k);
  if (i < 0) return [...list, ev.new];
  const next = list.slice();
  next[i] = ev.new;
  return next;
}

type LockDbRow = { lock_key: string; packet_id: string; user_id: string; heartbeat_at: string };
const lockFromRow = (r: LockDbRow): LockRow => ({ lockKey: r.lock_key, packetId: r.packet_id, userId: r.user_id, heartbeatAt: r.heartbeat_at });
const lockKeyOf = (l: Partial<LockRow>) => l.lockKey;

export type PacketState = {
  packet: Packet | null;
  items: PacketItem[];
  locks: LockRow[];
  profiles: Profiles;
  loading: boolean;
  error: string | null;
};

export function usePacket(packetId: string): PacketState & {
  setItems: (fn: (items: PacketItem[]) => PacketItem[]) => void;
  setPacket: (fn: (p: Packet) => Packet) => void;
} {
  const [state, setState] = useState<PacketState>({ packet: null, items: [], locks: [], profiles: new Map(), loading: true, error: null });

  useEffect(() => {
    const sb = supabaseBrowser();
    let cancelled = false;

    async function loadAll() {
      const [p, i, l, pr] = await Promise.all([
        sb.from('packets').select('*').eq('id', packetId).maybeSingle(),
        sb.from('packet_items').select('*').eq('packet_id', packetId),
        sb.from('locks').select('*').eq('packet_id', packetId),
        sb.from('profiles').select('id, username, display_name'),
      ]);
      if (cancelled) return;
      const error = p.error?.message ?? i.error?.message ?? l.error?.message ?? null;
      setState({
        packet: p.data ? packetFromRow(p.data as PacketRow) : null,
        items: ((i.data ?? []) as ItemRow[]).map(itemFromRow),
        locks: ((l.data ?? []) as LockDbRow[]).map(lockFromRow),
        profiles: new Map((pr.data ?? []).map((x) => [x.id, { displayName: x.display_name, username: x.username }])),
        loading: false,
        error: error ?? (p.data ? null : 'This packet doesn’t exist or was deleted.'),
      });
    }

    const onItem = (payload: { eventType: Change<ItemRow>['eventType']; new: ItemRow; old: Partial<ItemRow> }) => {
      if (payload.eventType === 'DELETE') {
        setState((s) => ({ ...s, items: applyChange(s.items, { eventType: 'DELETE', old: { id: payload.old.id } as Partial<PacketItem> }) }));
      } else {
        setState((s) => ({ ...s, items: applyChange(s.items, { eventType: payload.eventType, new: itemFromRow(payload.new) }) }));
      }
    };
    const onLock = (payload: { eventType: Change<LockDbRow>['eventType']; new: LockDbRow; old: Partial<LockDbRow> }) => {
      if (payload.eventType === 'DELETE') {
        setState((s) => ({ ...s, locks: applyChange(s.locks, { eventType: 'DELETE', old: { lockKey: payload.old.lock_key } }, lockKeyOf) }));
      } else {
        setState((s) => ({ ...s, locks: applyChange(s.locks, { eventType: payload.eventType, new: lockFromRow(payload.new) }, lockKeyOf) }));
      }
    };

    const itemFilter = `packet_id=eq.${packetId}`;
    let channel: ReturnType<typeof sb.channel> | null = null;

    async function start() {
      // Join the realtime socket as the signed-in user; joining as anon would be filtered to nothing by RLS.
      const { data: { session } } = await sb.auth.getSession();
      if (cancelled) return;
      await sb.realtime.setAuth(session?.access_token ?? null);
      if (cancelled) return;
      channel = sb
      // Unique per subscription: reusing a topic can hand back a channel that is still being torn down.
      .channel(`packet-${packetId}-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'packets', filter: `id=eq.${packetId}` },
        (payload) => setState((s) => ({ ...s, packet: packetFromRow(payload.new as PacketRow) })))
      // DELETE events can't be filtered; ids not in our lists are ignored by applyChange.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'packets' }, (payload) => {
        if ((payload.old as { id?: string }).id === packetId) setState((s) => ({ ...s, error: 'This packet was deleted.' }));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'packet_items', filter: itemFilter }, onItem as never)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'packet_items', filter: itemFilter }, onItem as never)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'packet_items' }, onItem as never)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'locks', filter: itemFilter }, onLock as never)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'locks', filter: itemFilter }, onLock as never)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'locks' }, onLock as never)
      .subscribe((status) => {
        // Load (or reload after a reconnect) once the subscription is live, so nothing is missed in between.
        if (status === 'SUBSCRIBED') loadAll();
      });
    }
    void start();

    return () => {
      cancelled = true;
      if (channel) sb.removeChannel(channel);
    };
  }, [packetId]);

  return {
    ...state,
    setItems: (fn) => setState((s) => ({ ...s, items: fn(s.items) })),
    setPacket: (fn) => setState((s) => (s.packet ? { ...s, packet: fn(s.packet) } : s)),
  };
}

export async function addItem(packetId: string, kind: PacketItem['kind'], section: Section, content: unknown): Promise<string> {
  const { data, error } = await supabaseBrowser().rpc('add_item', { p_packet: packetId, p_kind: kind, p_section: section, p_content: content });
  if (error) throw new Error(error.message);
  return data as string;
}
