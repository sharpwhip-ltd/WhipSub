-- Idempotent provider-event processing registry.
-- This migration does not enable any payment or supplier provider.
-- Only trusted server-side functions may claim or complete verified events.
-- Raw webhook payloads and secrets are deliberately not stored here.

create table public.provider_event_receipts (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (length(trim(provider)) between 1 and 80),
  event_id text not null check (length(trim(event_id)) between 1 and 200),
  payload_sha256 text not null check (payload_sha256 ~ '^[a-f0-9]{64}$'),
  processing_status text not null default 'processing'
    check (processing_status in ('processing','processed','rejected')),
  attempt_count integer not null default 1 check (attempt_count > 0),
  lease_expires_at timestamptz not null default (now() + interval '5 minutes'),
  lease_token uuid not null default gen_random_uuid(),
  received_at timestamptz not null default now(),
  completed_at timestamptz,
  outcome_code text,
  unique(provider, event_id),
  constraint provider_event_completion_state_check check (
    (processing_status = 'processing' and completed_at is null and outcome_code is null)
    or
    (processing_status in ('processed','rejected') and completed_at is not null and outcome_code is not null)
  )
);

create index provider_event_receipts_status_lease_idx
  on public.provider_event_receipts(processing_status, lease_expires_at);

alter table public.provider_event_receipts enable row level security;

create policy "owner finance reads provider event receipts"
  on public.provider_event_receipts
  for select to authenticated
  using (public.has_admin_role(array['owner','finance']));

revoke all on public.provider_event_receipts from public, anon, authenticated, service_role;
grant select on public.provider_event_receipts to authenticated;

create or replace function public.claim_provider_event(
  p_provider text,
  p_event_id text,
  p_payload_sha256 text
)
returns table(claimed boolean, receipt_id uuid, attempt_count integer, claim_token uuid)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  existing public.provider_event_receipts%rowtype;
  inserted_id uuid;
begin
  if p_provider is null or length(trim(p_provider)) not between 1 and 80
     or p_event_id is null or length(trim(p_event_id)) not between 1 and 200
     or p_payload_sha256 is null or p_payload_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid provider event identity or payload digest';
  end if;

  insert into public.provider_event_receipts(provider,event_id,payload_sha256)
  values (trim(p_provider),trim(p_event_id),p_payload_sha256)
  on conflict (provider,event_id) do nothing
  returning id into inserted_id;

  if inserted_id is not null then
    return query select true, r.id, r.attempt_count, r.lease_token
      from public.provider_event_receipts r where r.id = inserted_id;
    return;
  end if;

  select * into existing
  from public.provider_event_receipts r
  where r.provider = trim(p_provider) and r.event_id = trim(p_event_id)
  for update;

  if existing.payload_sha256 is distinct from p_payload_sha256 then
    raise exception 'Provider event ID was reused with a different payload digest';
  end if;

  if existing.processing_status in ('processed','rejected') then
    return query select false, existing.id, existing.attempt_count, existing.lease_token;
    return;
  end if;

  if existing.lease_expires_at > now() then
    return query select false, existing.id, existing.attempt_count, existing.lease_token;
    return;
  end if;

  update public.provider_event_receipts
  set attempt_count = attempt_count + 1,
      lease_expires_at = now() + interval '5 minutes',
      lease_token = gen_random_uuid()
  where id = existing.id
  returning * into existing;

  return query select true, existing.id, existing.attempt_count, existing.lease_token;
end;
$$;

create or replace function public.complete_provider_event(
  p_receipt_id uuid,
  p_claim_token uuid,
  p_final_status text,
  p_outcome_code text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  updated_count integer;
begin
  if p_receipt_id is null
     or p_claim_token is null
     or p_final_status is null
     or p_final_status not in ('processed','rejected')
     or p_outcome_code is null
     or length(trim(p_outcome_code)) not between 1 and 100 then
    raise exception 'Invalid provider event completion details';
  end if;

  update public.provider_event_receipts
  set processing_status = p_final_status,
      outcome_code = trim(p_outcome_code),
      completed_at = now(),
      lease_expires_at = now()
  where id = p_receipt_id
    and processing_status = 'processing'
    and lease_token = p_claim_token
    and lease_expires_at > now();

  get diagnostics updated_count = row_count;
  return updated_count = 1;
end;
$$;

revoke all on function public.claim_provider_event(text,text,text)
  from public, anon, authenticated, service_role;
revoke all on function public.complete_provider_event(uuid,uuid,text,text)
  from public, anon, authenticated, service_role;
grant execute on function public.claim_provider_event(text,text,text) to service_role;
grant execute on function public.complete_provider_event(uuid,uuid,text,text) to service_role;
