begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function public._test_rows_c(q text) returns int language plpgsql as $f$
declare n int; begin execute q; get diagnostics n = row_count; return n; end $f$;
grant execute on function public._test_rows_c(text) to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000ca', '_pgtap_c_a@qb.invalid'),
  ('00000000-0000-0000-0000-0000000000cb', '_pgtap_c_b@qb.invalid');
insert into public.profiles (id, username, display_name) values
  ('00000000-0000-0000-0000-0000000000ca', '_pgtap_c_alice', 'Alice'),
  ('00000000-0000-0000-0000-0000000000cb', '_pgtap_c_bob', 'Bob');
insert into public.packets (id, name) values
  ('10000000-0000-0000-0000-0000000000c1', 'PC'),
  ('10000000-0000-0000-0000-0000000000c2', 'PC2');
insert into public.packet_items (id, packet_id, kind, section, position, content) values
  ('20000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-0000000000c1', 'tossup', 'tossups', 1, '{}'),
  ('20000000-0000-0000-0000-0000000000c2', '10000000-0000-0000-0000-0000000000c1', 'tossup', 'tossups', 2, '{}');

set local role authenticated;

-- alice holds the item lock and starts a thread
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000ca","role":"authenticated"}';
select public.acquire_lock('item:20000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-0000000000c1');
insert into public.comments (id, packet_id, item_id, anchor_kind, anchor_id, quote, body, author_id) values
  ('30000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000c1',
   'clue', 'clue-1', 'Hard clue', 'Alice note', '00000000-0000-0000-0000-0000000000ca');

-- bob
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000cb","role":"authenticated"}';

select lives_ok($$insert into public.comments (id, packet_id, item_id, anchor_kind, body, author_id) values
  ('30000000-0000-0000-0000-0000000000c2', '10000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000c1',
   'question', 'Bob note', '00000000-0000-0000-0000-0000000000cb')$$, 'bob can comment while alice holds the lock');

select throws_ok($$insert into public.comments (packet_id, item_id, anchor_kind, body, author_id) values
  ('10000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000c1', 'question', '', '00000000-0000-0000-0000-0000000000cb')$$,
  '23514', null, 'empty body rejected');

select throws_ok($$insert into public.comments (packet_id, item_id, anchor_kind, body, author_id) values
  ('10000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000c1', 'question', 'x', '00000000-0000-0000-0000-0000000000ca')$$,
  '42501', null, 'author_id must be self');

select is(public._test_rows_c($q$update public.comments set body = 'hacked' where id = '30000000-0000-0000-0000-0000000000c1'$q$),
  0, 'bob cannot edit alice''s comment');

select lives_ok($$select public.set_comment_resolved('30000000-0000-0000-0000-0000000000c1', true)$$, 'anyone can resolve');

-- reply by bob to alice's thread: copies anchor + quote
insert into public.comments (id, packet_id, item_id, parent_id, anchor_kind, body, author_id) values
  ('30000000-0000-0000-0000-0000000000c3', '10000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000c1',
   '30000000-0000-0000-0000-0000000000c1', 'question', 'Bob reply', '00000000-0000-0000-0000-0000000000cb');

select throws_ok($$select public.set_comment_resolved('30000000-0000-0000-0000-0000000000c3', true)$$,
  'P0001', 'not a thread', 'resolve a reply is refused');

select throws_ok($$insert into public.comments (packet_id, item_id, parent_id, anchor_kind, body, author_id) values
  ('10000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000c2', '30000000-0000-0000-0000-0000000000c1',
   'question', 'wrong item', '00000000-0000-0000-0000-0000000000cb')$$,
  'P0001', 'reply must be on the same question', 'reply to another item''s thread refused');

-- back to alice
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000ca","role":"authenticated"}';

select throws_ok($$update public.comments set anchor_kind = 'answer' where id = '30000000-0000-0000-0000-0000000000c1'$$,
  '42501', null, 'alice cannot change anchor_kind');

select is(public._test_rows_c($q$delete from public.comments where id = '30000000-0000-0000-0000-0000000000c1'$q$),
  0, 'root with replies cannot be deleted');

reset role;
select is((select array[resolved_by::text, anchor_kind, anchor_id, quote] from public.comments where id = '30000000-0000-0000-0000-0000000000c3'),
  array[null, 'clue', 'clue-1', 'Hard clue'], 'reply copies anchor and quote');
select is((select resolved_by from public.comments where id = '30000000-0000-0000-0000-0000000000c1'),
  '00000000-0000-0000-0000-0000000000cb'::uuid, 'resolved_by is the resolver');
set local role authenticated;
select public.set_comment_resolved('30000000-0000-0000-0000-0000000000c1', false);
reset role;
select is((select array[resolved_at::text, resolved_by::text] from public.comments where id = '30000000-0000-0000-0000-0000000000c1'),
  array[null, null]::text[], 'reopen clears');
delete from public.packet_items where id = '20000000-0000-0000-0000-0000000000c1';
select is((select count(*)::int from public.comments where item_id = '20000000-0000-0000-0000-0000000000c1'), 0, 'deleting the item deletes comments');

select * from finish();
rollback;
