# Customer transaction confirmation — server implementation blueprint

**Status: PARTIALLY IMPLEMENTED / NOT LIVE.** Private credential/challenge storage and an atomic server-only challenge-consumption database function exist. No PIN or WebAuthn verification endpoint is live, and checkout remains disabled.

## Implemented database boundary

Migration 013 adds `verified_at` to private challenges and the `consume_customer_confirmation` function. It requires a challenge already marked verified by trusted server code, checks expiry and the stored snapshot hash, rechecks active catalogue price and service type, creates exactly one `awaiting_payment` order, and consumes the challenge in one transaction. Safe retries return the same order. Only `service_role` may execute it.

This function does **not** perform Argon2id PIN verification, WebAuthn signature verification, or payment. It must only be called after a maintained server-side cryptographic verifier succeeds. Never expose the service-role key or grant this function to browser roles.

## Runtime and CI evidence (2026-12-09)

The local CI workflow starts Supabase's Deno Edge Runtime and serves the current fail-closed Edge Functions. Successful run #48387602972 reports local Edge Runtime image `public.ecr.aws/supabase/edge-runtime:v1.80.0`; this is an image tag, not a Deno version or hosted-runtime confirmation. The payment webhook and admin update endpoint returned their expected HTTP 503 responses, and unauthenticated order creation returned HTTP 401.

The same run passed both CI jobs and all **93 pgTAP assertions across seven files**. This verifies the database suite and basic local serving/safe response behaviour only. It does not test Argon2id or WebAuthn libraries, identify the hosted runtime version, or prove cryptographic dependencies will work in production. See `TRANSACTION_AUTH_RUNTIME_REVIEW.md` for the remaining compatibility gate. Do not infer hosted compatibility from a passing local smoke test.

## Remaining required implementation

- Record the exact Deno version inside the local Edge Runtime and confirm the hosted runtime version through an authorised adult project owner.
- Add maintained, pinned Argon2id and WebAuthn server libraries compatible with the confirmed runtime.
- Implement authenticated credential enrolment, PIN verification, passkey challenge/assertion verification, origin/RP-ID/user-verification checks, rate limits, lockout/recovery and audit events.
- Set `verified_at` only after the server independently verifies the correct credential and challenge.
- Add Edge Function tests for wrong PIN, replay, expiry, cross-user access, altered snapshots, throttling and WebAuthn invalid assertions.
- Keep create-order, payment webhook, supplier fulfilment, wallet funding and withdrawals disabled until provider approval and full sandbox/end-to-end tests.

## Release boundary

The parent/guardian who is the genuine legal account holder must complete regulated provider and bank onboarding. Production database migration requires backup, migration-history review and explicit release approval. No production migration, merge or deployment is performed by this development change.
