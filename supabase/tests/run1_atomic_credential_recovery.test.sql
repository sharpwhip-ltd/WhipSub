begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
insert into auth.users (id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
values ('a1200000-0000-4000-8000-000000000001','authenticated','authenticated','run1-recovery-atomic@example.invalid','',now(),now(),now())
on conflict (id) do nothing;
insert into public.customer_transaction_credentials (user_id,method,pin_hash)
values ('a1200000-0000-4000-8000-000000000001','pin','$argon2id$v=19$m=19456,t=2,p=1$fixture$fixture');
insert into public.customer_transaction_credentials (user_id,method,webauthn_credential_id,webauthn_public_key)
values ('a1200000-0000-4000-8000-000000000001','passkey','run1-atomic-recovery-credential','Zml4dHVyZQ==');
insert into public.customer_confirmation_challenges (user_id,method,challenge,order_snapshot,snapshot_hash,idempotency_key,expires_at)
values ('a1200000-0000-4000-8000-000000000001','pin','run1-atomic-recovery-confirmation-challenge','{"purpose":"run1-atomic-recovery"}'::jsonb,repeat('a',64),'run1-atomic-recovery-idempotency',now()+interval '5 minutes');
insert into public.customer_webauthn_challenges (user_id,purpose,challenge,expires_at)
values ('a1200000-0000-4000-8000-000000000001','registration','run1-atomic-recovery-webauthn-challenge',now()+interval '5 minutes');
select is(public.revoke_customer_transaction_credentials('a1200000-0000-4000-8000-000000000001'),true,'recovery revocation RPC completes');
select is((select count(*) from public.customer_transaction_credentials where user_id='a1200000-0000-4000-8000-000000000001' and revoked_at is not null),2::bigint,'recovery revokes every active PIN and passkey');
select ok(exists(select 1 from public.customer_confirmation_challenges where user_id='a1200000-0000-4000-8000-000000000001' and consumed_at is not null),'recovery consumes pending transaction confirmations');
select ok(exists(select 1 from public.customer_webauthn_challenges where user_id='a1200000-0000-4000-8000-000000000001' and consumed_at is not null),'recovery consumes pending WebAuthn challenges');
select * from finish();
rollback;
