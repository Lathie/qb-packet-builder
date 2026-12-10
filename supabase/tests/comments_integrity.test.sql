begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000da', '_pgtap_d_a@qb.invalid'),
  ('00000000-0000-0000-0000-0000000000db', '_pgtap_d_b@qb.invalid');
insert into public.profiles (id, username, display_name) values
  ('00000000-0000-0000-0000-0000000000da', '_pgtap_d_alice', 'Alice'),
  ('00000000-0000-0000-0000-0000000000db', '_pgtap_d_bob', 'Bob');
insert into public.packets (id, name) values ('10000000-0000-0000-0000-0000000000d1', 'PD');
insert into public.packet_items (id, packet_id, kind, section, position, content) values
  ('20000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d1', 'tossup', 'tossups', 1, '{}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000db","role":"authenticated"}';

-- Bob tries to forge who resolved it and when things happened.
insert into public.comments (id, packet_id, item_id, anchor_kind, body, author_id, resolved_at, resolved_by, created_at, edited_at) values
  ('30000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-0000000000d1',
   'question', 'Forged', '00000000-0000-0000-0000-0000000000db', now(), '00000000-0000-0000-0000-0000000000da', '2001-01-01', '2001-01-01');

select is((select array[resolved_at::text, resolved_by::text, edited_at::text] from public.comments where id = '30000000-0000-0000-0000-0000000000d1'),
  array[null, null, null]::text[], 'forged resolve/edit columns are ignored on insert');
select ok((select created_at > now() - interval '1 minute' from public.comments where id = '30000000-0000-0000-0000-0000000000d1'),
  'created_at is set by the server');

select throws_ok($$update public.comments set edited_at = null where id = '30000000-0000-0000-0000-0000000000d1'$$,
  '42501', null, 'edited_at cannot be written directly');

update public.comments set body = 'Changed' where id = '30000000-0000-0000-0000-0000000000d1';
select ok((select edited_at is not null from public.comments where id = '30000000-0000-0000-0000-0000000000d1'),
  'changing the text marks it edited');

select is((select body from public.comments where id = '30000000-0000-0000-0000-0000000000d1'), 'Changed', 'author can still edit text');

select * from finish();
rollback;
