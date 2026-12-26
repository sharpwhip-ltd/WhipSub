-- Support-ticket input bounds and customer-controlled state protection.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select ok(
  (select relrowsecurity from pg_class where oid='public.support_tickets'::regclass),
  'support tickets retain row-level security'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='support_tickets'
      and policyname='customer creates support tickets'
      and cmd='INSERT'
      and roles @> array['authenticated']::name[]
      and with_check like '%auth.uid()%'
      and with_check like '%user_id%'
      and with_check like '%status = ''open''%'
  ),
  'authenticated customers can create only their own tickets in the open state'
);

select ok(
  not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='support_tickets'
      and cmd in ('UPDATE','DELETE','ALL')
  ),
  'customers cannot change or delete ticket workflow records'
);

select ok(
  exists (
    select 1 from pg_constraint
    where conrelid='public.support_tickets'::regclass
      and conname='support_tickets_subject_length_check'
      and pg_get_constraintdef(oid) like '%3%120%'
  ),
  'ticket subjects have a bounded length'
);

select ok(
  exists (
    select 1 from pg_constraint
    where conrelid='public.support_tickets'::regclass
      and conname='support_tickets_message_length_check'
      and pg_get_constraintdef(oid) like '%10%4000%'
  ),
  'ticket messages have a bounded length'
);

select ok(
  not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='support_tickets'
      and cmd='INSERT' and roles @> array['anon']::name[]
  ),
  'anonymous visitors cannot create support tickets'
);

select * from finish();
rollback;
