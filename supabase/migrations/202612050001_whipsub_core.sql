-- WhipSub core schema. Run in Supabase SQL editor.
create extension if not exists pgcrypto;

create type public.order_status as enum ('created','awaiting_payment','paid','processing','successful','failed','refunded','cancelled');
create type public.service_type as enum ('airtime','data','tv','electricity','airtime_cash');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text unique,
  preferred_language text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance_kobo bigint not null default 0 check (balance_kobo >= 0),
  currency text not null default 'NGN',
  updated_at timestamptz not null default now()
);

create table public.wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  direction text not null check (direction in ('credit','debit')),
  amount_kobo bigint not null check (amount_kobo > 0),
  reference text not null unique,
  description text not null,
  created_at timestamptz not null default now()
);

create table public.service_catalog (
  id uuid primary key default gen_random_uuid(),
  service_type public.service_type not null,
  provider text not null,
  network text,
  product_code text not null,
  product_name text not null,
  face_value_kobo bigint,
  selling_price_kobo bigint not null check (selling_price_kobo >= 0),
  active boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique(provider, product_code)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  service_type public.service_type not null,
  catalog_item_id uuid references public.service_catalog(id),
  customer_reference text not null,
  amount_kobo bigint not null check (amount_kobo > 0),
  status public.order_status not null default 'created',
  provider_reference text unique,
  idempotency_key text not null,
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, idempotency_key)
);

create table public.airtime_cash_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  network text not null,
  sender_phone text not null,
  amount_kobo bigint not null check (amount_kobo > 0),
  fee_kobo bigint not null check (fee_kobo >= 0),
  payout_kobo bigint not null check (payout_kobo >= 0),
  bank_name text,
  account_number_last4 text,
  status text not null default 'submitted' check (status in ('submitted','reviewing','approved','rejected','paid')),
  provider_reference text,
  created_at timestamptz not null default now()
);

create table public.payout_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  bank_code text not null,
  bank_name text not null,
  account_number_encrypted text not null,
  account_name text,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.referral_rewards (
  id uuid primary key default gen_random_uuid(),
  referrer_user_id uuid not null references public.profiles(id),
  referred_user_id uuid not null unique references public.profiles(id),
  amount_kobo bigint not null default 5000 check (amount_kobo = 5000),
  status text not null default 'pending' check (status in ('pending','eligible','credited','reversed')),
  qualifying_order_id uuid references public.orders(id),
  created_at timestamptz not null default now()
);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  subject text not null,
  message text not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  reason text,
  status text not null default 'requested',
  created_at timestamptz not null default now()
);

create table public.guest_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  created_at timestamptz not null default now()
);

create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','support','finance')),
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  payload jsonb not null,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(provider, event_id)
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id, full_name) values (new.id, new.raw_user_meta_data->>'full_name');
  insert into public.wallets(user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.wallet_ledger enable row level security;
alter table public.service_catalog enable row level security;
alter table public.orders enable row level security;
alter table public.airtime_cash_requests enable row level security;
alter table public.payout_accounts enable row level security;
alter table public.referral_rewards enable row level security;
alter table public.support_tickets enable row level security;
alter table public.account_deletion_requests enable row level security;
alter table public.admin_users enable row level security;
alter table public.audit_logs enable row level security;
alter table public.webhook_events enable row level security;
alter table public.guest_sessions enable row level security;

create policy "profile owner reads own profile" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "profile owner updates own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "wallet owner reads own wallet" on public.wallets for select to authenticated using (auth.uid() = user_id);
create policy "ledger owner reads own ledger" on public.wallet_ledger for select to authenticated using (auth.uid() = user_id);
create policy "active catalogue readable" on public.service_catalog for select to anon, authenticated using (active = true);
create policy "customer reads own orders" on public.orders for select to authenticated using (auth.uid() = user_id);
create policy "customer reads own airtime cash requests" on public.airtime_cash_requests for select to authenticated using (auth.uid() = user_id);
create policy "customer reads own payout accounts" on public.payout_accounts for select to authenticated using (auth.uid() = user_id);
create policy "customer reads own rewards" on public.referral_rewards for select to authenticated using (auth.uid() = referrer_user_id or auth.uid() = referred_user_id);
create policy "customer reads own support tickets" on public.support_tickets for select to authenticated using (auth.uid() = user_id);
create policy "customer creates support tickets" on public.support_tickets for insert to authenticated with check (auth.uid() = user_id);
create policy "customer requests deletion" on public.account_deletion_requests for insert to authenticated with check (auth.uid() = user_id);
-- No client write policies for wallets, ledger, orders, payout processing, rewards, admin, audit or webhook tables.
-- All financial and privileged mutations must be performed by audited server-side functions.
