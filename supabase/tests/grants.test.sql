begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- The app must not depend on Supabase's default grants: projects can be created without them.
select table_privs_are('public', 'profiles',     'service_role', array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']);
select table_privs_are('public', 'packets',      'service_role', array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']);
select table_privs_are('public', 'packet_items', 'service_role', array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']);
select table_privs_are('public', 'locks',        'service_role', array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']);
select table_privs_are('public', 'comments',     'service_role', array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']);

select table_privs_are('public', 'profiles',     'authenticated', array['SELECT']);
select table_privs_are('public', 'packets',      'authenticated', array['SELECT','INSERT','UPDATE']);
select table_privs_are('public', 'packet_items', 'authenticated', array['SELECT','UPDATE','DELETE']);
select table_privs_are('public', 'locks',        'authenticated', array['SELECT']);
select table_privs_are('public', 'comments',     'authenticated', array['SELECT','INSERT','DELETE']);
select column_privs_are('public', 'comments', 'body', 'authenticated', array['SELECT','INSERT','UPDATE']);
select column_privs_are('public', 'comments', 'anchor_kind', 'authenticated', array['SELECT','INSERT']);

select table_privs_are('public', 'profiles', 'anon', array[]::text[]);
select table_privs_are('public', 'comments', 'anon', array[]::text[]);

select * from finish();
rollback;
