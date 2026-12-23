-- Referral reward qualification and mutation permissions.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

select ok(
  to_regprocedure('public.credit_referral_reward(uuid,uuid)') is not null,
  'trusted referral credit function exists'
);
select ok(
  (select prosecdef from pg_proc
   where oid='public.credit_referral_reward(uuid,uuid)'::regprocedure),
  'referral credit runs as a security-definer function'
);
select ok(
  (select proconfig @> array['search_path=pg_catalog, public']
   from pg_proc
   where oid='public.credit_referral_reward(uuid,uuid)'::regprocedure),
  'referral credit uses a trusted search path'
);
select ok(
  has_function_privilege('service_role','public.credit_referral_reward(uuid,uuid)','EXECUTE'),
  'only trusted server role can credit referral rewards'
);
select ok(
  not has_function_privilege('anon','public.credit_referral_reward(uuid,uuid)','EXECUTE')
  and not has_function_privilege('authenticated','public.credit_referral_reward(uuid,uuid)','EXECUTE'),
  'browser roles cannot credit referral rewards'
);
select ok(
  (select relrowsecurity from pg_class where oid='public.referral_rewards'::regclass),
  'referral rewards retain row-level security'
);
select ok(
  not has_table_privilege('authenticated','public.referral_rewards','INSERT')
  and not has_table_privilege('authenticated','public.referral_rewards','UPDATE'),
  'customers cannot create or mutate referral reward records'
);
select ok(
  not has_table_privilege('anon','public.wallets','UPDATE')
  and not has_table_privilege('authenticated','public.wallets','UPDATE'),
  'browser roles cannot alter wallet balances'
);
select ok(
  not has_table_privilege('anon','public.wallet_ledger','INSERT')
  and not has_table_privilege('authenticated','public.wallet_ledger','INSERT'),
  'browser roles cannot post wallet ledger credits'
);

select * from finish();
rollback;
