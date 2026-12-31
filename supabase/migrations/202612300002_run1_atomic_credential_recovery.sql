-- Atomically revoke transaction credentials and all pending confirmation challenges.
-- Server-only RPC: the operation either commits all revocations or none.
create or replace function public.revoke_customer_transaction_credentials(p_user_id uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if p_user_id is null then raise exception 'User is required'; end if;
  update public.customer_transaction_credentials
    set revoked_at = coalesce(revoked_at, now()), updated_at = now()
    where user_id = p_user_id and revoked_at is null;
  update public.customer_confirmation_challenges
    set consumed_at = now() where user_id = p_user_id and consumed_at is null;
  update public.customer_webauthn_challenges
    set consumed_at = now() where user_id = p_user_id and consumed_at is null;
  return true;
end;
$$;
revoke all on function public.revoke_customer_transaction_credentials(uuid) from public, anon, authenticated;
grant execute on function public.revoke_customer_transaction_credentials(uuid) to service_role;
comment on function public.revoke_customer_transaction_credentials(uuid) is
  'Atomically revokes active PIN/passkey credentials and consumes pending confirmation and WebAuthn challenges for one user. Recovery never authorizes a transaction.';
