# Transaction-authentication runtime compatibility review

**Review date:** 2026-12-10  
**Decision:** PARTIALLY VERIFIED; cryptographic compatibility remains BLOCKED. Customer checkout remains disabled. Runs 41–45 did not bypass this gate.

## Verified local runtime

- Successful local CI run #48388170826 used Supabase Edge Runtime image `public.ecr.aws/supabase/edge-runtime:v1.80.0`.
- The official Edge Runtime v1.80.0 source declares its embedded Deno package version as **2.1.4** in [deno/Cargo.toml](https://github.com/supabase/edge-runtime/blob/v1.80.0/deno/Cargo.toml).
- The next checked release, Edge Runtime v1.81.0, also declares Deno 2.1.4 in its [source manifest](https://github.com/supabase/edge-runtime/blob/v1.81.0/deno/Cargo.toml).
- This identifies the local image's embedded Deno version from the tagged source; it does not establish the actual hosted project's runtime version. The official Deno release schedule lists the Deno 2.1 LTS maintenance end as **April 30, 2025**, so this local runtime line is no longer supported for security updates. See [Deno's release schedule](https://docs.deno.com/runtime/fundamentals/stability_and_releases/).
- CI runs `supabase functions serve --no-verify-jwt` and smoke-tests the current fail-closed functions:
  - `payment-webhook` returns HTTP 503 with `WEBHOOK_NOT_CONFIGURED`;
  - unauthenticated `create-order` returns HTTP 401;
  - `admin-update-order` returns HTTP 503 with `ADMIN_FLOW_NOT_CONFIGURED`.
- CI run [#48448617303](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/48448617303) completed successfully on 2026-12-10: both `validate` and `database-tests` passed. The database suite passed **99 pgTAP assertions across seven files**, replayed all 14 migrations from scratch, and completed isolated Edge Runtime startup and fail-closed endpoint smoke tests. This does not test PIN/passkey verification because no cryptographic verifier is implemented.

## Cryptographic compatibility findings

- The current `@simplewebauthn/server` 14.2.x documentation explicitly requires Deno v2.4.x or higher. The local Deno 2.1.4 runtime is below that declared minimum, so do not install this version in the current function runtime. See the [package's published requirements](https://simplewebauthn.dev/docs/packages/server). Although earlier SimpleWebAuthn 13.x releases may declare lower minimums, pinning an older library would not solve the unsupported Deno 2.1 runtime; do not trade runtime security updates for compatibility.
- Deno's built-in Argon2id WebCrypto support was added in Deno 2.9 according to the [Deno Web Platform API documentation](https://docs.deno.com/runtime/reference/web_platform_apis/). It is not available in Deno 2.1.4.
- Deno 2.1 introduced direct WebAssembly imports, so a WASM-based implementation is technically possible at the runtime-feature level. That does **not** establish that any particular Argon2id package is maintained, secure, compatible with Supabase Edge Runtime permissions, or suitable for production. No package is approved until pinned-version source review and known-answer tests pass.
- Supabase documents npm compatibility broadly, but that is not a substitute for a package's declared minimum Deno version or an Edge Runtime integration test. Do not infer compatibility from the fact that a package installs in Deno.
- Third-party Argon2 candidates surfaced during research either rely on Deno FFI/native downloads or have not yet passed a pinned-version compatibility, maintenance, memory-budget and known-answer test review. None has been approved for WhipSub.
- Hosted runtime version must be confirmed from the actual project's Edge Function logs (`served_by`) by an authorised adult project owner. Do not assume hosted and local versions match.

## Why implementation remains paused

Adding an unverified cryptographic dependency could break authentication or weaken transaction approval. Do not:
- implement password/PIN hashing or WebAuthn signature checks from scratch;
- mark a challenge verified from browser-supplied data;
- use a weaker substitute merely to make CI green;
- expose service-role credentials;
- enable checkout or issue receipts while this gate is unresolved.

## Required compatibility gate

1. An authorised adult project owner confirms the hosted Edge Runtime/Deno version from the real project logs.
2. Decide whether to upgrade the supported runtime safely or select maintained libraries explicitly compatible with the verified runtime.
3. Pin exact Argon2id and WebAuthn package versions; review source, dependencies, license, runtime permissions and supply-chain provenance.
4. Add isolated per-function dependency manifests and lockfiles; verify package integrity in CI.
5. Add import/type-check tests and positive/negative cryptographic known-answer vectors inside the same Edge Runtime.
6. Test WebAuthn origin, RP ID, user-verification, challenge expiry, replay rejection, cross-user isolation and credential counter handling; test PIN throttling, lockout and recovery.
7. Only after all tests pass, implement authenticated endpoints and let trusted server code set `verified_at` after independent verification.

## Current safe state

The database-only atomic approval-consumption boundary remains implemented and tested. CI local Edge Runtime smoke tests pass for existing fail-closed endpoints. No PIN/passkey verification endpoint has been added, and no customer purchase can be confirmed.


## Runs 41–45 compatibility outcome

- The repository's pinned local CI runtime remains Edge Runtime v1.80.0 / Deno 2.1.4. The reviewed SimpleWebAuthn 14.2.x and built-in Deno Argon2id requirements remain incompatible.
- This development pass does not claim to have resolved the runtime issue: the hosted project's actual Edge Runtime version is not available in repository evidence, and upgrading a production Edge Runtime is outside the requested repository-only scope.
- No cryptographic dependency was added, no PIN hash or WebAuthn verifier was improvised, and no browser-supplied approval can mark a challenge verified.
- PIN/passkey endpoints remain unimplemented and checkout remains disabled. A compatible maintained cryptographic runtime/library combination remains a blocking technical requirement.
