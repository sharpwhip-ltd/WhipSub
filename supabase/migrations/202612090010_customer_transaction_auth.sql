-- Private storage for future customer transaction PIN/passkey verification.
-- This migration creates storage only; no endpoint or checkout is activated.
-- Argon2id hashing and WebAuthn signature verification must occur in reviewed
-- server-side code using maintained cryptographic libraries.

create table public.customer_transaction_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  method text not null check (method in ('pin','passkey')),
  pin_hash text,
  webauthn_credential_id text,
  webauthn_public_key text,
  webauthn_sign_count bigint not null default 0 check (webauthn_sign_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint customer_transaction_credential_method_shape check (
    (method = 'pin'
      and pin_hash is not null
      and pin_hash like '$argon2id$%'
      and webauthn_credential_id is null
      and webauthn_public_key is null
      and webauthn_sign_count = 0)
    or
    (method = 'passkey'
      and pin_hash is null
      and webauthn_credential_id is not null
      and length(trim(webauthn_credential_id)) > 0
      and webauthn_public_key is not null
      and length(trim(webauthn_public_key)) > 0)
  )
);

create unique index customer_transaction_one_active_pin
  on public.customer_transaction_credentials(user_id)
  where method = 'pin' and revoked_at is null;

create unique index customer_transaction_passkey_id_unique
  on public.customer_transaction_credentials(webauthn_credential_id)
  where method = 'passkey';

create index customer_transaction_credentials_user_idx
  on public.customer_transaction_credentials(user_id, created_at desc);

create table public.customer_confirmation_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  method text not null check (method in ('pin','passkey')),
  challenge text not null check (length(trim(challenge)) >= 32),
  order_snapshot jsonb not null check (jsonb_typeof(order_snapshot) = 'object'),
  snapshot_hash text not null check (snapshot_hash ~ '^[a-f0-9]{64}$'),
  idempotency_key text not null check (length(trim(idempotency_key)) > 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  constraint customer_confirmation_challenge_expiry check (expires_at > created_at),
  constraint customer_confirmation_challenge_consumption check (
    consumed_at is null or consumed_at >= created_at
  ),
  unique(user_id, idempotency_key)
);

create index customer_confirmation_challenges_expiry_idx
  on public.customer_confirmation_challenges(expires_at)
  where consumed_at is null;

create table public.customer_transaction_auth_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  credential_id uuid not null references public.customer_transaction_credentials(id) on delete cascade,
  window_started_at timestamptz not null,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now(),
  primary key(user_id, credential_id)
);

alter table public.customer_transaction_credentials enable row level security;
alter table public.customer_confirmation_challenges enable row level security;
alter table public.customer_transaction_auth_attempts enable row level security;

revoke all on public.customer_transaction_credentials,
  public.customer_confirmation_challenges,
  public.customer_transaction_auth_attempts
  from public, anon, authenticated;

grant select, insert, update, delete on public.customer_transaction_credentials to service_role;
grant select, insert, update, delete on public.customer_confirmation_challenges to service_role;
grant select, insert, update, delete on public.customer_transaction_auth_attempts to service_role;

comment on table public.customer_transaction_credentials is
  'Private server-only transaction PIN Argon2id verifiers and WebAuthn public credentials. Never store PIN plaintext or biometric templates.';
comment on table public.customer_confirmation_challenges is
  'Private one-time, expiring challenges bound by server code to an immutable purchase snapshot and idempotency key.';
comment on table public.customer_transaction_auth_attempts is
  'Private server-only failed-attempt counters and temporary lock state for transaction authentication.';
