# Customer transaction confirmation — server implementation blueprint

**Status: PARTIALLY IMPLEMENTED / NOT LIVE.** Private credential/challenge storage and an atomic server-only challenge-consumption database function exist. No PIN or WebAuthn verification endpoint is live, and checkout remains disabled.

## Implemented database boundary

Migration 013 adds `verified_at` to private challenges and the `consume_customer_confirmation` function. It requires a challenge already marked verified by trusted server code, checks expiry and the stored snapshot hash, rechecks active catalogue price and service type, creates exactly one `awaiting_payment` order, and consumes the challenge in one transaction. Safe retries return the same order. Only `service_role` may execute it.

This function does **not** perform Argon2id PIN verification, WebAuthn signature verification, or payment. It must only be called after a maintained server-side cryptographic verifier succeeds. Never expose the service-role key or grant this function to browser roles.

## Runtime and CI evidence (2026-12-10)

Successful CI runs use the local Supabase Edge Runtime image `v1.80.0`. The official tag's source manifest declares embedded Deno **2.1.4**. Edge Runtime v1.81.0 also declares Deno 2.1.4. See [v1.80.0 source](https://github.com/supabase/edge-runtime/blob/v1.80.0/deno/Cargo.toml) and [v1.81.0 source](https://github.com/supabase/edge-runtime/blob/v1.81.0/deno/Cargo.toml).

The current `@simplewebauthn/server` 14.2.0 listing requires Deno 2.4 or newer, so it is not compatible with the local Deno 2.1.4 runtime. Deno's built-in Argon2id arrived in Deno 2.9, so it is also unavailable in this local runtime. Hosted runtime compatibility remains unknown until the authorised adult project owner checks actual Edge Function logs.

CI run [#48448965744](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/48448965744) passed both `validate` and `database-tests`, including **99 pgTAP assertions across seven files**. The database job replayed all **14 migrations** from scratch, started the isolated Edge Runtime and passed fail-closed Edge Function smoke tests. These tests do not test cryptographic libraries or a hosted production runtime.

## Remaining required implementation

- Confirm the hosted runtime through an authorised adult project owner.
- Select and pin maintained Argon2id and WebAuthn libraries compatible with the verified runtime, or plan a safe supported runtime upgrade.
- Implement authenticated credential enrolment, PIN verification, passkey challenge/assertion verification, origin/RP-ID/user-verification checks, rate limits, lockout/recovery and audit events.
- Set `verified_at` only after the server independently verifies the correct credential and challenge.
- Add Edge Function tests for wrong PIN, replay, expiry, cross-user access, altered snapshots, throttling and WebAuthn invalid assertions.
- Keep create-order, payment webhook, supplier fulfilment, wallet funding and withdrawals disabled until provider approval and full sandbox/end-to-end tests.

## Release boundary

The parent/guardian who is the genuine legal account holder must complete regulated provider and bank onboarding. Production database migration requires backup, migration-history review and explicit release approval. No production migration, merge or deployment is performed by this documentation update.
