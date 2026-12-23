-- Guest-session token isolation and expiry cleanup.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.guest_sessions'::regclass),
  'guest sessions retain row-level security'
);
select ok(
  not has_table_privilege('anon','public.guest_sessions','SELECT'),
  'anonymous clients cannot read guest token hashes'
);
select ok(
  not has_table_privilege('authenticated','public.guest_sessions','SELECT'),
  'signed-in clients cannot read guest token hashes'
);
select ok(
  has_table_privilege('service_role','public.guest_sessions','SELECT'),
  'server service role retains access to guest sessions'
);
select ok(
  exists(select 1 from pg_indexes
    where schemaname='public' and tablename='guest_sessions'
      and indexname='guest_sessions_expires_at_idx'),
  'expiry index supports cleanup of expired sessions'
);
select ok(
  (select prosecdef from pg_proc
    where oid='public.purge_expired_guest_sessions()'::regprocedure),
  'expiry cleanup runs with controlled definer privileges'
);
select ok(
  (select proconfig @> array['search_path=pg_catalog, public']
    from pg_proc
    where oid='public.purge_expired_guest_sessions()'::regprocedure),
  'expiry cleanup uses a trusted search path'
);

insert into public.guest_sessions(token_hash, created_at, expires_at)
values
  ('guest-expired-test-token-hash', now() - interval '1 hour', now() - interval '30 minutes'),
  ('guest-active-test-token-hash', now() - interval '5 minutes', now() + interval '25 minutes');

set local role service_role;
select is(public.purge_expired_guest_sessions(), 1,
  'cleanup removes exactly the expired guest session');
select is((select count(*)::integer from public.guest_sessions
  where token_hash='guest-active-test-token-hash'), 1,
  'cleanup preserves an active guest session');
reset role;

select * from finish();
rollback;
