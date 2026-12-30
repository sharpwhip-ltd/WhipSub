-- Correct atomic authentication throttling updates.
-- Local CI/review migration only; do not apply to production without approval.
create or replace function public.record_customer_transaction_auth_failure(
  p_user_id uuid,
  p_purpose text
)
returns table(failed_attempts integer, locked_until timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_user_id is null or p_purpose is null or p_purpose not in
    ('pin-enrol','pin-verify','passkey-register','passkey-verify','recovery') then
    raise exception 'Invalid authentication limit request';
  end if;

  insert into public.customer_transaction_auth_limits as current_limit
    (user_id, purpose, window_started_at, failed_attempts, locked_until, updated_at)
  values (p_user_id, p_purpose, now(), 1, null, now())
  on conflict (user_id, purpose) do update set
    window_started_at = case
      when current_limit.window_started_at <= now() - interval '15 minutes'
      then now()
      else current_limit.window_started_at
    end,
    failed_attempts = case
      when current_limit.window_started_at <= now() - interval '15 minutes'
      then 1
      else current_limit.failed_attempts + 1
    end,
    locked_until = case
      when current_limit.window_started_at <= now() - interval '15 minutes'
      then null
      when current_limit.failed_attempts + 1 >= 5
      then now() + interval '15 minutes'
      else current_limit.locked_until
    end,
    updated_at = now();

  return query
    select limits.failed_attempts, limits.locked_until
    from public.customer_transaction_auth_limits as limits
    where limits.user_id = p_user_id and limits.purpose = p_purpose;
end;
$$;

revoke all on function public.record_customer_transaction_auth_failure(uuid,text)
  from public, anon, authenticated;
grant execute on function public.record_customer_transaction_auth_failure(uuid,text)
  to service_role;
