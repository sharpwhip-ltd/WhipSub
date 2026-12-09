# Transaction-authentication runtime compatibility review

**Review date:** 2026-12-09  
**Decision:** BLOCKED pending a reproducible runtime compatibility test. Customer checkout remains disabled.

## What was verified

- The project uses Supabase Edge Functions, which Supabase documents as Deno-based TypeScript functions.
- Supabase recommends per-function `deno.json` dependency manifests, which would isolate authentication dependencies from other functions.
- The repository's CI uses Supabase CLI 3.5.0 for database tests but starts the local stack with `--exclude ... edge-runtime ...`. It therefore does not compile, import or execute Edge Function code.
- The current `supabase/config.toml` contains no function-specific runtime pin or dependency manifest.
- The current `@simplewebauthn/server` package documentation advertises Deno v2.4.x and newer. The repository has not established that its hosted Supabase Edge Runtime meets that minimum.
- No Argon2id implementation has been pinned and verified against the actual Edge Runtime in this repository.

## Why implementation is paused

A package's Deno support statement is not proof that it runs inside the deployed Supabase Edge Runtime. Adding a cryptographic dependency without a working runtime test could leave authentication endpoints broken or tempt an unsafe hand-written fallback.

Do not:
- implement password/PIN hashing or WebAuthn signature checks from scratch;
- mark a challenge verified from browser-supplied data;
- use a weaker substitute merely to make CI green;
- expose service-role credentials;
- enable checkout or issue receipts while this gate is unresolved.

## Required compatibility gate

1. Record the exact local Edge Runtime version and Deno compatibility reported by `supabase functions serve` using the pinned Supabase CLI version.
2. Obtain the hosted runtime version from the actual project's Edge Function logs (`served_by`) through an authorised adult project owner; do not assume local and hosted versions match.
3. Select exact, maintained Argon2id and WebAuthn package versions whose published support includes the confirmed runtime. Review transitive dependencies and license.
4. Add isolated per-function dependency manifests and lockfiles; pin exact versions and verify integrity in CI.
5. Add a CI job that includes Edge Runtime and runs type-check/import smoke tests plus positive and negative cryptographic test vectors.
6. Test WebAuthn origin, RP ID, user-verification, challenge expiry, replay rejection, cross-user isolation and credential counter handling; test PIN throttling, lockout and recovery.
7. Only after all tests pass, implement authenticated endpoints and let trusted server code set `verified_at` after independent verification.

## Current safe state

The database-only atomic approval-consumption boundary remains implemented and tested. The Edge Function payment, order and admin scaffolds remain fail-closed. No authentication endpoint has been added, and no customer purchase can be confirmed.
