-- QB Packet Builder schema: profiles, packets, items, locks.
-- Writes are gated by locks, enforced here (RLS + security-definer functions).

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  display_name text not null,
  is_admin boolean not null default false
);

create table public.packets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  header text[] not null default '{}',
  show_bonus_difficulty boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

create table public.packet_items (
  id uuid primary key default gen_random_uuid(),
  packet_id uuid not null references public.packets (id) on delete cascade,
  kind text not null check (kind in ('tossup', 'bonus', 'note')),
  section text not null check (section in ('tossups', 'bonuses')),
  position int not null,
  content jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  constraint packet_items_kind_section check (
    (kind <> 'tossup' or section = 'tossups') and (kind <> 'bonus' or section = 'bonuses')
  )
);
create index packet_items_packet_idx on public.packet_items (packet_id, section, position);

create table public.locks (
  lock_key text primary key,
  packet_id uuid not null references public.packets (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  acquired_at timestamptz not null default now(),
  heartbeat_at timestamptz not null default now()
);
create index locks_packet_idx on public.locks (packet_id);

-- updated_at / updated_by bookkeeping
create function public.touch_updated() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;

create trigger packets_touch before insert or update on public.packets
  for each row execute function public.touch_updated();
create trigger packet_items_touch before insert or update on public.packet_items
  for each row execute function public.touch_updated();

-- ── Locks ────────────────────────────────────────────────────────────────
-- A lock is fresh while its heartbeat is newer than 60 seconds.

create function public.holds_lock(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from locks
    where lock_key = p_key and user_id = auth.uid()
      and heartbeat_at > now() - interval '60 seconds'
  );
$$;

-- Returns the holder after the attempt: the caller's id on success.
create function public.acquire_lock(p_key text, p_packet uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  holder uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into locks (lock_key, packet_id, user_id)
  values (p_key, p_packet, auth.uid())
  on conflict (lock_key) do update
    set user_id = auth.uid(), acquired_at = now(), heartbeat_at = now()
    where locks.user_id = auth.uid()
       or locks.heartbeat_at < now() - interval '60 seconds';
  select user_id into holder from locks where lock_key = p_key;
  return holder;
end $$;

create function public.heartbeat_lock(p_key text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update locks set heartbeat_at = now() where lock_key = p_key and user_id = auth.uid();
  return found;
end $$;

create function public.release_lock(p_key text) returns void
language sql security definer set search_path = public as $$
  delete from locks where lock_key = p_key and user_id = auth.uid();
$$;

-- ── Items ────────────────────────────────────────────────────────────────

create function public.add_item(p_packet uuid, p_kind text, p_section text, p_content jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  perform pg_advisory_xact_lock(hashtext(p_packet::text));
  insert into packet_items (packet_id, kind, section, position, content)
  values (
    p_packet, p_kind, p_section,
    coalesce((select max(position) from packet_items where packet_id = p_packet and section = p_section), 0) + 1,
    p_content
  )
  returning id into new_id;
  return new_id;
end $$;

create function public.reorder_section(p_packet uuid, p_section text, p_ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not holds_lock('packet:' || p_packet) then raise exception 'packet lock required'; end if;
  update packet_items i
     set section = p_section, position = o.ord
    from unnest(p_ids) with ordinality as o(id, ord)
   where i.id = o.id and i.packet_id = p_packet;
end $$;

create function public.delete_packet(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists (
    select 1 from locks
    where packet_id = p_id and user_id <> auth.uid()
      and heartbeat_at > now() - interval '60 seconds'
  ) then
    raise exception 'packet in use';
  end if;
  delete from packets where id = p_id;
end $$;

-- Only signed-in users may call the functions.
revoke execute on function public.holds_lock(text), public.acquire_lock(text, uuid), public.heartbeat_lock(text),
  public.release_lock(text), public.add_item(uuid, text, text, jsonb), public.reorder_section(uuid, text, uuid[]),
  public.delete_packet(uuid) from public, anon;
grant execute on function public.holds_lock(text), public.acquire_lock(text, uuid), public.heartbeat_lock(text),
  public.release_lock(text), public.add_item(uuid, text, text, jsonb), public.reorder_section(uuid, text, uuid[]),
  public.delete_packet(uuid) to authenticated;

-- ── Row-level security ───────────────────────────────────────────────────

alter table public.profiles enable row level security;
alter table public.packets enable row level security;
alter table public.packet_items enable row level security;
alter table public.locks enable row level security;

create policy profiles_read on public.profiles for select to authenticated using (true);

create policy packets_read on public.packets for select to authenticated using (true);
create policy packets_create on public.packets for insert to authenticated with check (true);
create policy packets_update on public.packets for update to authenticated
  using (public.holds_lock('packet:' || id)) with check (public.holds_lock('packet:' || id));

create policy items_read on public.packet_items for select to authenticated using (true);
create policy items_update on public.packet_items for update to authenticated
  using (public.holds_lock('item:' || id)) with check (public.holds_lock('item:' || id));
create policy items_delete on public.packet_items for delete to authenticated
  using (public.holds_lock('item:' || id));

create policy locks_read on public.locks for select to authenticated using (true);

-- Anonymous visitors get nothing.
revoke all on public.profiles, public.packets, public.packet_items, public.locks from anon;
-- Signed-in users write only through policies / functions above.
revoke insert, update, delete on public.profiles, public.locks from authenticated;
revoke insert on public.packet_items from authenticated;

-- ── Realtime ─────────────────────────────────────────────────────────────
alter table public.packet_items replica identity full;
alter table public.locks replica identity full;
alter publication supabase_realtime add table public.packets, public.packet_items, public.locks;
