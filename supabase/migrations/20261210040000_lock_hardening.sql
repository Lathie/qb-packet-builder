-- Audit fixes: narrow what a lock holder may change, validate lock keys, and give
-- background tabs more room before their lock goes stale (60 s → 90 s).

-- ── Column grants: only what the app writes ─────────────────────────────
revoke insert, update on public.packets from authenticated;
grant insert (name, header, show_bonus_difficulty) on public.packets to authenticated;
grant update (name, header, show_bonus_difficulty) on public.packets to authenticated;

revoke update on public.packet_items from authenticated;
grant update (content) on public.packet_items to authenticated;

-- ── Locks: fresh for 90 seconds ─────────────────────────────────────────
create or replace function public.holds_lock(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from locks
    where lock_key = p_key and user_id = auth.uid()
      and heartbeat_at > now() - interval '90 seconds'
  );
$$;

-- Keys are 'packet:<packet id>' or 'item:<item id>', and must belong to p_packet.
create or replace function public.acquire_lock(p_key text, p_packet uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  holder uuid;
  kind text := split_part(p_key, ':', 1);
  target text := substr(p_key, length(kind) + 2);
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if target !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or not (
       (kind = 'packet' and target::uuid = p_packet and exists (select 1 from packets where id = p_packet))
       or (kind = 'item' and exists (select 1 from packet_items where id = target::uuid and packet_id = p_packet))
     ) then
    raise exception 'bad lock key';
  end if;
  insert into locks (lock_key, packet_id, user_id)
  values (p_key, p_packet, auth.uid())
  on conflict (lock_key) do update
    set user_id = auth.uid(), acquired_at = now(), heartbeat_at = now()
    where locks.user_id = auth.uid()
       or locks.heartbeat_at < now() - interval '90 seconds';
  select user_id into holder from locks where lock_key = p_key;
  return holder;
end $$;

create or replace function public.delete_packet(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists (
    select 1 from locks
    where packet_id = p_id and user_id <> auth.uid()
      and heartbeat_at > now() - interval '90 seconds'
  ) then
    raise exception 'packet in use';
  end if;
  delete from packets where id = p_id;
end $$;

-- Lock rows left behind by deleted items (nothing else removes them).
create function public.drop_item_lock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from locks where lock_key = 'item:' || old.id;
  return old;
end $$;
create trigger packet_items_drop_lock after delete on public.packet_items
  for each row execute function public.drop_item_lock();
