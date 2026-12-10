-- Explicit table privileges. Supabase projects can be created without the default grants
-- ("automatically expose new tables" off), so the app states exactly what each role may do.
-- Row-level security still decides which rows; these grants decide which operations exist at all.

grant usage on schema public to authenticated, service_role;

-- Server-side admin actions, the account script and the keep-alive ping.
grant all on public.profiles, public.packets, public.packet_items, public.locks, public.comments to service_role;

-- Signed-in users: reset to exactly what the app uses.
revoke all on public.profiles, public.packets, public.packet_items, public.locks, public.comments from authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update on public.packets to authenticated;          -- delete only via delete_packet()
grant select, update, delete on public.packet_items to authenticated;     -- insert only via add_item()
grant select on public.locks to authenticated;                            -- writes only via lock functions
grant select, insert, delete on public.comments to authenticated;
grant update (body) on public.comments to authenticated;                  -- edited_at is stamped by trigger

revoke all on public.profiles, public.packets, public.packet_items, public.locks, public.comments from anon;
