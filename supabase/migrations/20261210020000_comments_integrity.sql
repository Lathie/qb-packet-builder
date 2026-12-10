-- Server-owned comment fields: clients can't backdate, fake "Resolved by", or hide an edit.

create or replace function public.comments_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  root comments;
begin
  if new.packet_id is distinct from (select packet_id from packet_items where id = new.item_id) then
    raise exception 'item not in packet';
  end if;
  new.created_at := now();
  new.edited_at := null;
  new.resolved_at := null;
  new.resolved_by := null;
  if new.parent_id is not null then
    select * into root from comments where id = new.parent_id;
    if root.id is null or root.parent_id is not null or root.item_id <> new.item_id then
      raise exception 'reply must be on the same question';
    end if;
    new.anchor_kind := root.anchor_kind;
    new.anchor_id := root.anchor_id;
    new.quote := root.quote;
  end if;
  return new;
end $$;

create function public.comments_before_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end $$;

create trigger comments_mark_edited before update on public.comments
  for each row execute function public.comments_before_update();

-- Authors may change only the text; edited_at is stamped by the trigger above.
revoke update on public.comments from authenticated;
grant update (body) on public.comments to authenticated;
