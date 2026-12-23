-- Referral code issuance and signup attribution security contract.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

select ok(
  to_regclass('public.referral_codes') is not null,
  'private referral code table exists'
);
select ok(
  (select relrowsecurity from pg_class where oid='public.referral_codes'::regclass),
  'referral codes enforce row-level security'
);
select ok(
  exists(select 1 from pg_policies where schemaname='public'
    and tablename='referral_codes'
    and policyname='customers read their own referral code'
    and cmd='SELECT'),
  'customers can read only their own referral code'
);
select ok(
  not exists(select 1 from pg_policies where schemaname='public'
    and tablename='referral_codes'
    and cmd in ('INSERT','UPDATE','DELETE','ALL')),
  'customers cannot create or change referral codes directly'
);
select ok(
  has_function_privilege('authenticated','public.get_or_create_my_referral_code()','EXECUTE'),
  'signed-in customers can safely retrieve their own code'
);
select ok(
  not has_function_privilege('anon','public.get_or_create_my_referral_code()','EXECUTE'),
  'anonymous visitors cannot retrieve referral codes'
);
select ok(
  (select prosecdef from pg_proc
   where oid='public.get_or_create_my_referral_code()'::regprocedure),
  'referral code retrieval uses a security-definer function'
);
select ok(
  (select proconfig @> array['search_path=pg_catalog, public, extensions']
   from pg_proc
   where oid='public.handle_new_user()'::regprocedure),
  'signup trigger uses a trusted search path'
);
select ok(
  exists(select 1 from pg_trigger where tgname='on_auth_user_created' and not tgisinternal),
  'auth signup trigger remains attached'
);
select ok(
  has_table_privilege('service_role','public.referral_codes','INSERT')
  and not has_table_privilege('anon','public.referral_codes','INSERT')
  and not has_table_privilege('authenticated','public.referral_codes','INSERT'),
  'only trusted server-side signup code can insert referral codes'
);

select * from finish();
rollback;
