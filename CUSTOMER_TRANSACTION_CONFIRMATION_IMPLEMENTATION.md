# Customer transaction confirmation — server implementation blueprint

**Status: PARTIALLY IMPLEMENTED / NOT LIVE.** Private credential/challenge storage and an atomic server-only challenge-consumption database function exist. No PIN or WebAuthn verification endpoint is live, and checkout remains disabled.

## Implemented database boundary

Migration 013 adds `verified_at` to private challenges and the `consume_customer_confirmation` function. It requires a challenge already marked verified by trusted server code, checks expiry and the stored snapshot hash, rechecks active catalogue price and service type, creates exactly one `awaiting_payment` order, and consumes the challenge in one transaction. Safe retries return the same order. Only `service_role` may execute it.

This function does **not** perform Argon2id PIN verification, WebAuthn signature verification, or payment. It must only be called after a maintained server-side cryptographic verifier succeeds. Never expose the service-role key or grant this function to browser roles.

## Credential storage tests — PR #20

PR #20 is merged: https://github.com/sharpwhip-ltd/WhipSub/pull/20

Merge commit: `9c58dc7962555ba90320ba0e1f613e080d7d3b28`

CI run #300 completed successfully: https://github.com/sharpwhip-ltd/WhipSub/actions/runs/49719525499

Both `validate` and `database-tests` passed. The database job successfully started the isolated Supabase stack, smoke-tested fail-closed Edge Functions, replayed migrations and executed pgTAP tests. PR #20 adds four database assertions covering:
- acceptance of an Argon2id-formatted PIN verifier;
- rejection of a plaintext PIN value;
- storage of a passkey credential identifier and public key;
- rejection of a second active PIN for the same user.

These are **storage constraint tests only**. The sample Argon2id-formatted string is a fixture, not proof that a real Argon2id hash was generated or verified. Passkey storage is not proof that WebAuthn assertions are verified. The PR does not add a cryptographic verifier, authentication endpoint, payment flow or purchase flow.

## Runtime and CI evidence

Successful CI runs use the local Supabase Edge Runtime image `v1.80.0`. Its official source manifest declares embedded Deno **2.1.4**. Edge Runtime v1.81.0 also declares Deno 2.1.4. See [v1.80.0 source](https://github.com/supabase/edge-runtime/blob/v1.80.0/deno/Cargo.toml) and [v1.81.0 source](https://github.com/supabase/edge-runtime/blob/v1.81.0/deno/Cargo.toml).

The current `@simplewebauthn/server` 14.2.0 listing requires Deno 2.4 or newer, so it is not compatible with the local Deno 2.1.4 runtime. Deno's built-in Argon2id arrived in Deno 2.9, so it is also unavailable in this local runtime. Hosted runtime compatibility remains unknown until the authorised adult project owner checks actual Edge Function logs.

CI run #300 verifies repository code in an isolated local environment. It does not certify the hosted production runtime, production database, or cryptographic verification. See [the runtime compatibility review](TRANSACTION_AUTH_RUNTIME_REVIEW.md).

## Remaining required implementation

- Confirm the hosted runtime through an authorised adult project owner.
- Select and pin maintained Argon2id and WebAuthn libraries compatible with the verified runtime, or plan a safe supported runtime upgrade.
- Implement authenticated credential enrolment, PIN verification, passkey challenge/assertion verification, origin/RP-ID/user-verification checks, rate limits, lockout/recovery and audit events.
- Set `verified_at` only after the server independently verifies the correct credential and challenge.
- Add Edge Function tests for wrong PIN, replay, expiry, cross-user access, altered snapshots, throttling and WebAuthn invalid assertions.
- Keep create-order, payment webhook, supplier fulfilment, wallet funding and withdrawals disabled until provider approval and full sandbox/end-to-end tests.

## Release boundary

The parent/guardian who is the genuine legal account holder must complete regulated provider and bank onboarding. Production database migration requires backup, migration-history review and explicit release approval. No production migration, merge or deployment is performed by this documentation update.


## Documentation release update — 2026-12-16

PR #21 is merged (merge commit `2d5716297fbe68446d5d4b14e9ce6c44196a9367`). Its CI run #302 passed both `validate` and `database-tests`: https://github.com/sharpwhip-ltd/WhipSub/actions/runs/49720035334.

PR #21 records the PR #20 credential-storage test evidence. It does not add an authentication endpoint or cryptographic implementation. The local runtime compatibility issue remains unresolved, the hosted runtime remains unverified, and no PIN/passkey verifier is approved. The existing database function must only be called after a trusted server has independently verified the credential and order-bound challenge. Checkout remains disabled.
