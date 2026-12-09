# Customer transaction confirmation — server implementation blueprint

**Status: DESIGN ONLY / NOT IMPLEMENTED / NOT LIVE.** This document is an implementation contract for a future, separately reviewed migration and Edge Function work. It does not activate checkout, create payment intents, or prove PIN/passkey verification.

## Security boundary

The browser is an untrusted client. It may display the review and collect a PIN or WebAuthn assertion, but it cannot decide that authentication succeeded, create an order, consume an approval, change payment status, or create a receipt. All security-sensitive decisions happen in trusted server code and database transactions. The service-role key and provider secrets stay server-side.

A successful PIN/passkey check authorises one exact purchase attempt; it is not evidence of payment. Payment verification and supplier delivery remain separate requirements for a successful order and receipt.

## Proposed data model (for a future migration)

Names and columns below are a design proposal, not existing tables.

### `customer_transaction_credentials`

- `id`, `user_id`, `method` (`pin` or `webauthn`), `created_at`, `updated_at`, `revoked_at`.
- PIN credential: Argon2id verifier and reviewed parameters only. No plaintext PIN, reversible encryption, PIN hint, or client-provided success flag.
- WebAuthn credential: credential ID, public key, signature counter where applicable, transports and server-validated metadata. Never store biometric templates or sensor data.
- Unique active credential constraints must prevent accidental duplicate credential registration. Credential changes require recent re-authentication and audit events.

### `customer_confirmation_challenges`

- Random challenge ID and cryptographically random challenge secret/hash; `user_id`; `order_snapshot` or immutable canonical snapshot; `snapshot_hash`; `idempotency_key`; `method`; `expires_at`; `consumed_at`; `created_at`.
- Snapshot binds service/catalog item, recipient/customer reference, amount, currency, fees, total, and a server-generated order/idempotency reference. Values must be loaded/revalidated from trusted catalogue and pricing data, not accepted as authoritative from the browser.
- One challenge can authorise at most one order attempt. Expiry and consumption are enforced atomically in the database, not by a client timer.
- Do not place PINs, passkey private material, secrets, or unnecessary personal data in challenge rows or logs.

### `customer_auth_attempts` (or equivalent rate-limit store)

- Per-user and per-credential attempt windows, failure counters, lock-until timestamp and audit metadata.
- Enforce throttling and progressive delay server-side. Avoid permanent lockout that lets an attacker deny service to another user. Recovery must be a separately authenticated, audited flow.

## Required server flow

1. **Prepare review:** authenticated server endpoint validates the active catalogue item, recipient format, current server-side price/fees and currency. It returns a short-lived review plus a random challenge identifier. It does not create a paid order.
2. **Verify method:** PIN endpoint verifies the submitted PIN against the stored Argon2id verifier; passkey endpoint verifies WebAuthn challenge, origin, RP ID, credential ownership, signature and required user verification. Both paths enforce attempt limits and return generic failure messages.
3. **Authorise exact snapshot:** server recomputes the canonical snapshot hash and checks the challenge belongs to the signed-in user, is unexpired, matches all reviewed order fields and has not been consumed.
4. **Atomic consume/create:** a narrowly scoped server-only database function locks the challenge, rechecks expiry/user/hash/unused state, consumes it exactly once and creates one pending order under the same transaction. Unique idempotency constraints make retries safe. A changed amount or recipient requires a new review and challenge.
5. **Payment and fulfilment:** only after the approved payment-provider flow is integrated may the server create/confirm a payment intent. A signed, provider-specific webhook independently verifies payment. Supplier delivery is independently verified and idempotently recorded.
6. **Receipt:** the existing trusted receipt function remains the final gate: verified payment plus confirmed supplier delivery. A successful PIN/passkey assertion alone never creates a receipt.

## Required endpoint boundaries

- `prepare-transaction`: authenticated customer; read/revalidate catalogue and calculate price on server; create expiring challenge.
- `verify-transaction-pin`: authenticated customer; verify hash and throttling; never return a reusable “PIN valid” token to the browser.
- `verify-transaction-passkey`: authenticated customer; verify WebAuthn assertion on server; enforce `userVerification: required`.
- `consume-transaction-approval`: internal/server-only atomic operation; recheck and consume challenge while creating the pending order. Never grant execute to `anon` or ordinary `authenticated` roles.
- `create-order` and `payment-webhook`: remain fail-closed HTTP 503 until the complete approved provider/supplier implementation and end-to-end tests exist.

Endpoint names are proposed. Do not add decorative PIN or biometric UI before these server contracts exist.

## Abuse and correctness tests required before activation

- Wrong PIN, repeated attempts, progressive delay, temporary lock and safe recovery.
- Expired, missing, malformed, cross-user and already-consumed challenge.
- Replay and simultaneous duplicate submissions; exactly one pending order is created.
- Altered service, recipient, amount, currency, fees, catalogue price or idempotency key.
- PIN credential revoked or changed during an outstanding challenge.
- WebAuthn invalid signature, wrong origin/RP ID, missing user verification, unknown/revoked credential and counter anomalies.
- Network retry after server commit returns the same order result without duplicate payment or fulfilment.
- Payment success with supplier failure; supplier response without verified payment; duplicate/out-of-order webhook events.
- Customer cannot read another customer's credentials/challenges or mutate orders, payment evidence, delivery evidence or receipts.
- Android Chrome, passkey-unavailable fallback, accessibility, keyboard-only and supported desktop browser coverage.

## Release gates

- Review the migration and RPC privileges independently; default-deny RLS and explicit revokes are mandatory.
- Use a maintained Argon2id implementation with reviewed parameters and constant-time verification where supported.
- WebAuthn implementation must use a maintained server library and verify every protocol field; do not hand-roll signature validation.
- Add database and Edge Function tests, then real browser tests and provider sandbox end-to-end tests.
- Keep all financial operations disabled until the adult legal account holder has completed provider onboarding and the complete release checklist is signed off.
- Do not apply migrations to the existing production Supabase project without backup, migration-history review and explicit release approval.

## Current repository truth

The existing checkout/order and payment-webhook Edge Functions deliberately return HTTP 503. The PIN/passkey experience, credential tables, challenge tables and verification endpoints described here do not exist yet. The existing receipt gate is separate and remains restricted to verified payment plus confirmed supplier delivery.
