-- Referral wallet credit remains disabled; eligibility is a separate, non-financial step.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

select ok(
  to_regprocedure('public.credit_referral_reward(uuid,uuid)') is not null,
  'legacy wallet-credit routine is retained only as a disabled placeholder'
);
select ok(
  (select prosecdef from pg_proc
   where oid='public.credit_referral_reward(uuid,uuid)'::regprocedure),
  'disabled legacy routine remains SECURITY DEFINER'
);
select ok(
  not has_function_privilege('service_role','public.credit_referral_reward(uuid,uuid)','EXECUTE')
  and not has_function_privilege('anon','public.credit_referral_reward(uuid,uuid)','EXECUTE')
  and not has_function_privilege('authenticated','public.credit_referral_reward(uuid,uuid)','EXECUTE'),
  'browser roles cannot credit referral rewards; service-role execution is also revoked'
);
select ok(
  has_function_privilege('service_role','public.qualify_referral_reward(uuid,uuid)','EXECUTE'),
  'only trusted server role can record referral eligibility'
);
select ok(
  not has_function_privilege('anon','public.qualify_referral_reward(uuid,uuid)','EXECUTE')
  and not has_function_privilege('authenticated','public.qualify_referral_reward(uuid,uuid)','EXECUTE'),
  'browser roles cannot record referral eligibility'
);
select ok(
  (select relrowsecurity from pg_class where oid='public.referral_rewards'::regclass),
  'referral rewards retain row-level security'
);
select ok(
  not exists (select 1 from pg_policies where schemaname='public'
    and tablename='referral_rewards' and cmd in ('INSERT','UPDATE','DELETE','ALL')),
  'customers have no referral reward write policies'
);
select ok(not has_table_privilege('service_role','public.referral_rewards','UPDATE'),
  'service role cannot bypass the qualification function with direct updates');
select ok(
  not has_table_privilege('service_role','public.referral_rewards','INSERT')
  and not has_table_privilege('service_role','public.referral_rewards','UPDATE')
  and not has_table_privilege('service_role','public.referral_rewards','DELETE')
  and not has_table_privilege('service_role','public.referral_rewards','TRUNCATE')
  and not has_table_privilege('service_role','public.referral_rewards','TRIGGER')
  and not has_table_privilege('service_role','public.referral_rewards','REFERENCES'),
  'service role has no direct referral mutation or table-control privileges'
);
select ok(
  not has_table_privilege('anon','public.referral_rewards','SELECT')
  and not has_table_privilege('anon','public.referral_rewards','TRUNCATE')
  and not has_table_privilege('authenticated','public.referral_rewards','INSERT')
  and not has_table_privilege('authenticated','public.referral_rewards','UPDATE')
  and not has_table_privilege('authenticated','public.referral_rewards','DELETE')
  and not has_table_privilege('authenticated','public.referral_rewards','TRUNCATE')
  and not has_table_privilege('authenticated','public.referral_rewards','TRIGGER')
  and not has_table_privilege('authenticated','public.referral_rewards','REFERENCES'),
  'referral records expose only the intended authenticated read access'
);
select ok(
  not has_table_privilege('anon','public.wallets','TRUNCATE')
  and not has_table_privilege('authenticated','public.wallets','INSERT')
  and not has_table_privilege('authenticated','public.wallets','UPDATE')
  and not has_table_privilege('authenticated','public.wallets','DELETE')
  and not has_table_privilege('authenticated','public.wallets','TRUNCATE')
  and not has_table_privilege('authenticated','public.wallet_ledger','INSERT')
  and not has_table_privilege('authenticated','public.wallet_ledger','UPDATE')
  and not has_table_privilege('authenticated','public.wallet_ledger','DELETE')
  and not has_table_privilege('authenticated','public.wallet_ledger','TRUNCATE')
  and not has_table_privilege('service_role','public.wallets','INSERT')
  and not has_table_privilege('service_role','public.wallets','UPDATE')
  and not has_table_privilege('service_role','public.wallets','DELETE')
  and not has_table_privilege('service_role','public.wallet_ledger','INSERT')
  and not has_table_privilege('service_role','public.wallet_ledger','UPDATE')
  and not has_table_privilege('service_role','public.wallet_ledger','DELETE'),
  'wallet and ledger changes require a separately reviewed trusted write path'
);
select ok(not has_table_privilege('authenticated','public.wallets','UPDATE'),
  'customers cannot directly mutate wallet balances');
select ok(not has_table_privilege('authenticated','public.wallet_ledger','INSERT'),
  'customers cannot directly create wallet ledger credits');
select ok(
  not exists (select 1 from pg_policies where schemaname='public'
    and tablename in ('wallets','wallet_ledger')
    and cmd in ('INSERT','UPDATE','DELETE','ALL')),
  'browser roles have no wallet mutation policies'
);

select * from finish();
rollback;
