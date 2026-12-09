# Transaction-authentication runtime compatibility review

**Review date:** 2026-12-09  
**Decision:** PARTIALLY VERIFIED; cryptographic compatibility remains BLOCKED. Customer checkout remains disabled.

## What CI now verifies

- Supabase Edge Functions run in a Deno-based local Edge Runtime.
- The development workflow starts the local Supabase stack without excluding `edge-runtime`.
- CI pulled the local Supabase Edge Runtime image `public.ecr.aws/supabase/edge-runtime:v1.80.0` in successful run #48387602972. This is the observed container image tag, not a verified Deno version and not proof of the hosted runtime version.
- CI runs `supabase functions serve --no-verify-jwt` and smoke-tests the current fail-closed functions:
  - `payment-webhook` returns HTTP 503 with `WEBHOOK_NOT_CONFIGURED`;
  - unauthenticated `create-order` returns HTTP 401;
  - `admin-update-order` returns HTTP 503 with `ADMIN_FLOW_NOT_CONFIGURED`.
- Workflow run #48387602972 passed both `validate` and `database-tests`. Its database job reports **7 test files and 93 passing pgTAP assertions**, and the local Edge Runtime smoke tests passed.
- These checks prove that the existing function entrypoints can be served and return their expected safe responses in the CI local runtime.

## What is not yet verified

- The exact Deno version inside the local Edge Runtime container has not been recorded or tested against cryptographic packages.
- The CI image tag `v1.80.0` is observed in runner logs; it is not an explicit runtime compatibility pin in the project configuration.
- CI does not test Argon2id or WebAuthn packages, compile a cryptographic verifier, or prove hosted Supabase runtime compatibility.
- The hosted runtime version must be confirmed from the actual project's Edge Function logs (`served_by`) by an authorised adult project owner; do not assume local and hosted versions match.
- No Argon2id implementation has been pinned and verified against the actual Edge Runtime in this repository.
- The SimpleWebAuthn server package documentation advertises Deno v2.4.x or newer, but that requirement has not been proven against this project's hosted runtime.

## Why implementation remains paused

A package's Deno support statement is not proof that it runs inside the deployed Supabase Edge Runtime. Adding a cryptographic dependency without a reproducible compatibility test could leave authentication endpoints broken or tempt an unsafe hand-written fallback.

Do not:
- implement password/PIN hashing or WebAuthn signature checks from scratch;
- mark a challenge verified from browser-supplied data;
- use a weaker substitute merely to make CI green;
- expose service-role credentials;
- enable checkout or issue receipts while this gate is unresolved.

## Required compatibility gate

1. Record the exact Deno version from inside the local Edge Runtime and keep the observed image tag visible in CI.
2. Obtain the hosted runtime version from the actual project's Edge Function logs through an authorised adult project owner.
3. Select exact, maintained Argon2id and WebAuthn package versions whose published support includes the confirmed runtime. Review transitive dependencies and license.
4. Add isolated per-function dependency manifests and lockfiles; pin exact versions and verify integrity in CI.
5. Add CI import/type-check tests and positive/negative cryptographic test vectors inside the same local Edge Runtime.
6. Test WebAuthn origin, RP ID, user-verification, challenge expiry, replay rejection, cross-user isolation and credential counter handling; test PIN throttling, lockout and recovery.
7. Only after all tests pass, implement authenticated endpoints and let trusted server code set `verified_at` after independent verification.

## Current safe state

The database-only atomic approval-consumption boundary remains implemented and tested. The CI local Edge Runtime smoke tests pass for existing fail-closed endpoints. No PIN/passkey verification endpoint has been added, and no customer purchase can be confirmed.
