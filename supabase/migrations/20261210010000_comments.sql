-- Review comments: threads anchored to parts of a question. Outside the lock system on purpose.

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  packet_id uuid not null references public.packets (id) on delete cascade,
  item_id uuid not null references public.packet_items (id) on delete cascade,
  parent_id uuid references public.comments (id) on delete cascade,
  anchor_kind text not null check (anchor_kind in ('question', 'clue', 'answer', 'leadin', 'part')),
  anchor_id text,
  quote text not null default '',
  body text not null check (char_length(body) between 1 and 4000),
  author_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null
);
create index comments_item_idx on public.comments (item_id);
create index comments_packet_idx on public.comments (packet_id);

-- Keep packet_id honest, and make replies hang off a root of the same question (copying its anchor).
create function public.comments_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  root comments;
begin
  if new.packet_id is distinct from (select packet_id from packet_items where id = new.item_id) then
    raise exception 'item not in packet';
  end if;
  if new.parent_id is not null then
    select * into root from comments where id = new.parent_id;
    if root.id is null or root.parent_id is not null or root.item_id <> new.item_id then
      raise exception 'reply must be on the same question';
    end if;
    new.anchor_kind := root.anchor_kind;
    new.anchor_id := root.anchor_id;
    new.quote := root.quote;
    new.resolved_at := null;
    new.resolved_by := null;
  end if;
  return new;
end $$;

create trigger comments_reply_check before insert on public.comments
  for each row execute function public.comments_before_insert();

create function public.set_comment_resolved(p_id uuid, p_resolved boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists (select 1 from comments where id = p_id and parent_id is not null) then
    raise exception 'not a thread';
  end if;
  update comments
     set resolved_at = case when p_resolved then now() end,
         resolved_by = case when p_resolved then auth.uid() end
   where id = p_id;
end $$;

revoke execute on function public.set_comment_resolved(uuid, boolean) from public, anon;
grant execute on function public.set_comment_resolved(uuid, boolean) to authenticated;

alter table public.comments enable row level security;

create policy comments_read on public.comments for select to authenticated using (true);
create policy comments_create on public.comments for insert to authenticated
  with check (author_id = auth.uid());
create policy comments_edit on public.comments for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy comments_delete on public.comments for delete to authenticated
  using (author_id = auth.uid() and not exists (select 1 from public.comments r where r.parent_id = comments.id));

revoke all on public.comments from anon;
-- Authors may change only the text of their own comments.
revoke update on public.comments from authenticated;
grant update (body, edited_at) on public.comments to authenticated;

alter table public.comments replica identity full;
alter publication supabase_realtime add table public.comments;
