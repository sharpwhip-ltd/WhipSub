-- Browser roles must not receive table-maintenance or trigger/reference powers.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

select ok(
  case
    when current_setting('server_version_num')::integer >= 170000 then
      not exists (
        select 1
        from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relkind in ('r', 'p')
          and (
            has_table_privilege('anon', c.oid, 'MAINTAIN,TRUNCATE,TRIGGER,REFERENCES')
            or has_table_privilege('authenticated', c.oid, 'MAINTAIN,TRUNCATE,TRIGGER,REFERENCES')
          )
      )
    else
      not exists (
        select 1
        from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relkind in ('r', 'p')
          and (
            has_table_privilege('anon', c.oid, 'TRUNCATE,TRIGGER,REFERENCES')
            or has_table_privilege('authenticated', c.oid, 'TRUNCATE,TRIGGER,REFERENCES')
          )
      )
  end,
  'browser roles hold no unsupported maintenance, TRUNCATE, TRIGGER or REFERENCES privileges on existing public tables'
);

select ok(
  not exists (
    select 1
    from pg_catalog.pg_default_acl d
    cross join lateral pg_catalog.aclexplode(d.defaclacl) a
    where d.defaclrole = 'postgres'::regrole
      and d.defaclnamespace = 'public'::regnamespace
      and d.defaclobjtype = 'r'
      and a.grantee in (0, 'anon'::regrole, 'authenticated'::regrole)
      and a.privilege_type in ('MAINTAIN', 'TRUNCATE', 'TRIGGER', 'REFERENCES')
  ),
  'future public tables created by postgres do not grant those privileges to browser roles'
);

select * from finish();
rollback;
