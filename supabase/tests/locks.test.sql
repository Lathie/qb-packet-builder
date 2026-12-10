begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- test helper: run a statement as the current role and return affected rows
create function public._test_rows(q text) returns int language plpgsql as $f$
declare n int; begin execute q; get diagnostics n = row_count; return n; end $f$;
grant execute on function public._test_rows(text) to authenticated;

-- Two users, one packet with one tossup
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', '_pgtap_a@qb.invalid'),
  ('00000000-0000-0000-0000-00000000000b', '_pgtap_b@qb.invalid');
insert into public.profiles (id, username, display_name) values
  ('00000000-0000-0000-0000-00000000000a', '_pgtap_alice', 'Alice'),
  ('00000000-0000-0000-0000-00000000000b', '_pgtap_bob', 'Bob');
insert into public.packets (id, name) values ('10000000-0000-0000-0000-000000000001', 'P');
insert into public.packet_items (id, packet_id, kind, section, position, content) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'tossup', 'tossups', 1, '{"v":0}');

-- as alice
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

select is(public.acquire_lock('item:20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-00000000000a'::uuid, 'acquire free lock returns caller');

select is(public._test_rows($q$update public.packet_items set content = '{"v":1}' where id = '20000000-0000-0000-0000-000000000001'$q$),
  1, 'update with lock succeeds');

select is(public._test_rows($q$update public.packets set name = 'X' where id = '10000000-0000-0000-0000-000000000001'$q$),
  0, 'packet update without packet lock affects 0 rows');

select throws_ok($$insert into public.packet_items (packet_id, kind, section, position, content)
  values ('10000000-0000-0000-0000-000000000001', 'note', 'tossups', 9, '{}')$$,
  '42501', null, 'direct item insert is denied');

select throws_ok($$insert into public.locks (lock_key, packet_id, user_id)
  values ('item:zzz', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a')$$,
  '42501', null, 'direct lock insert is denied');

-- as bob
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';

select is(public.acquire_lock('item:20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-00000000000a'::uuid, 'second acquire returns first holder');

select is(public.heartbeat_lock('item:20000000-0000-0000-0000-000000000001'), false, 'heartbeat by non-holder is false');

select is(public._test_rows($q$update public.packet_items set content = '{"v":2}' where id = '20000000-0000-0000-0000-000000000001'$q$),
  0, 'update without lock affects 0 rows');

select is(public._test_rows($q$delete from public.packet_items where id = '20000000-0000-0000-0000-000000000001'$q$),
  0, 'delete without lock affects 0 rows');

select is((select content->>'v' from public.packet_items where id = '20000000-0000-0000-0000-000000000001'), '1', 'content unchanged by non-holder');

select throws_ok($$select public.reorder_section('10000000-0000-0000-0000-000000000001', 'tossups', array['20000000-0000-0000-0000-000000000001'::uuid])$$,
  'P0001', 'packet lock required', 'reorder requires packet lock');

select throws_ok($$select public.delete_packet('10000000-0000-0000-0000-000000000001')$$,
  'P0001', 'packet in use', 'delete_packet refused while another user holds a lock');

-- make alice's lock stale (as superuser), then bob takes it
reset role;
update public.locks set heartbeat_at = now() - interval '91 seconds' where lock_key = 'item:20000000-0000-0000-0000-000000000001';
set local role authenticated;

select is(public.acquire_lock('item:20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-00000000000b'::uuid, 'stale lock can be taken');

select is(public.acquire_lock('packet:10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-00000000000b'::uuid, 'bob gets packet lock');

select throws_ok($$select public.reorder_section('10000000-0000-0000-0000-000000000001', 'bonuses', array['20000000-0000-0000-0000-000000000001'::uuid])$$,
  '23514', null, 'tossup cannot move to bonuses');

select lives_ok($$select public.release_lock('item:20000000-0000-0000-0000-000000000001')$$, 'release own lock');

-- add_item appends within the section
select public.add_item('10000000-0000-0000-0000-000000000001', 'bonus', 'bonuses', '{}');
select public.add_item('10000000-0000-0000-0000-000000000001', 'bonus', 'bonuses', '{}');
select is(array(select position from public.packet_items
                 where packet_id = '10000000-0000-0000-0000-000000000001' and section = 'bonuses' order by position),
  array[1, 2], 'add_item appends');

select is((select count(*)::int from public.locks where user_id = '00000000-0000-0000-0000-00000000000a'), 0, 'taken-over lock no longer belongs to alice');

select lives_ok($$select public.delete_packet('10000000-0000-0000-0000-000000000001')$$, 'delete_packet succeeds when only own locks');

select * from finish();
rollback;
