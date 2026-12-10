begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

create function public._test_rows2(q text) returns int language plpgsql as $f$
declare n int; begin execute q; get diagnostics n = row_count; return n; end $f$;
grant execute on function public._test_rows2(text) to authenticated;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', '_pgtap_h@qb.invalid');
insert into public.profiles (id, username, display_name) values ('00000000-0000-0000-0000-0000000000e1', '_pgtap_hal', 'Hal');
insert into public.packets (id, name) values
  ('10000000-0000-0000-0000-0000000000e1', 'P1'),
  ('10000000-0000-0000-0000-0000000000e2', 'P2');
insert into public.packet_items (id, packet_id, kind, section, position, content) values
  ('20000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e1', 'tossup', 'tossups', 1, '{"v":0}');

-- Only the columns the app writes are writable.
select column_privs_are('public', 'packet_items', 'content',   'authenticated', array['SELECT','UPDATE']);
select column_privs_are('public', 'packet_items', 'packet_id', 'authenticated', array['SELECT']);
select column_privs_are('public', 'packet_items', 'position',  'authenticated', array['SELECT']);
select column_privs_are('public', 'packets', 'header',     'authenticated', array['SELECT','INSERT','UPDATE']);
select column_privs_are('public', 'packets', 'id',         'authenticated', array['SELECT']);
select column_privs_are('public', 'packets', 'created_at', 'authenticated', array['SELECT']);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';

select is(public.acquire_lock('item:20000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e1'),
  '00000000-0000-0000-0000-0000000000e1'::uuid, 'item lock with matching packet');

select throws_ok($$update public.packet_items set packet_id = '10000000-0000-0000-0000-0000000000e2'
  where id = '20000000-0000-0000-0000-0000000000e1'$$, '42501', null, 'lock holder cannot move an item to another packet');

select is(public._test_rows2($q$update public.packet_items set content = '{"v":1}' where id = '20000000-0000-0000-0000-0000000000e1'$q$),
  1, 'lock holder can still save content');

select throws_ok($$select public.acquire_lock('item:20000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e2')$$,
  'P0001', 'bad lock key', 'item lock under the wrong packet is refused');

select throws_ok($$select public.acquire_lock('packet:10000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e2')$$,
  'P0001', 'bad lock key', 'packet lock under the wrong packet is refused');

select throws_ok($$select public.acquire_lock('junk', '10000000-0000-0000-0000-0000000000e1')$$,
  'P0001', 'bad lock key', 'arbitrary lock keys are refused');

-- A lock is fresh for 90 seconds (gives throttled background tabs room to heartbeat).
reset role;
update public.locks set heartbeat_at = now() - interval '75 seconds' where lock_key = 'item:20000000-0000-0000-0000-0000000000e1';
set local role authenticated;
select ok(public.holds_lock('item:20000000-0000-0000-0000-0000000000e1'), 'lock still fresh after 75 s');
reset role;
update public.locks set heartbeat_at = now() - interval '91 seconds' where lock_key = 'item:20000000-0000-0000-0000-0000000000e1';
set local role authenticated;
select ok(not public.holds_lock('item:20000000-0000-0000-0000-0000000000e1'), 'lock stale after 91 s');

-- Deleting an item takes its lock row with it.
select public.acquire_lock('item:20000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e1');
delete from public.packet_items where id = '20000000-0000-0000-0000-0000000000e1';
select is((select count(*)::int from public.locks where lock_key = 'item:20000000-0000-0000-0000-0000000000e1'), 0,
  'deleting an item removes its lock');

select * from finish();
rollback;
