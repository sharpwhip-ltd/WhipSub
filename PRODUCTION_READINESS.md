# WhipSub production readiness and release gates

**Status: CUSTOMER WEBSITE DEPLOYED; FINANCIAL SERVICES NOT PRODUCTION READY (2026-12-26).**

- Latest verified code commit before Run 11: `984b275110b9913583e51c79f56db9bbc06ad0fe` (Run 10). Run 10 development checks [#51992294632](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51992294632) and Pages deployment [#51992294701](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51992294701) both completed successfully; frontend validation, isolated database tests and deployment passed.
- Customer support ticket submission is implemented for signed-in, email-verified customers. Customers can read their own recent tickets. The private staff support queue is MFA/AAL2-gated and read-only; staff replies are not implemented. Production currently has zero provisioned staff accounts and zero tickets.
- The read-only VTUAgent catalogue remains the only supplier integration. Validity diagnostics report supplied/missing values; missing durations are never inferred. The actual supplier response still needs confirmation through safe diagnostics.
- Verified production database changes include customer receipt schema/guard, owner notifications, financial ledger structures, referral-code support, support-ticket controls and security hardening. Production migration tracking could not be reconciled, so do not assume every repository migration is applied.
- Payment collection, checkout, wallet funding, supplier purchases/fulfilment, refunds, airtime-to-cash and withdrawals remain disabled. Order creation, payment webhook and admin-order functions remain fail-closed placeholders. Payout-account access remains blocked pending encryption and managed key lifecycle.

This document separates repository/CI evidence, deployed static website functionality, production database changes and external provider approval. A green GitHub workflow is not production financial approval. Do not accept customer funds or enable money movement until every applicable gate below is independently verified and authorised by the adult account holder.

## Completed and deployed website foundation

- Responsive, mobile-first customer website and 16-service catalogue deployed to GitHub Pages. The latest release includes the tablet/mobile layout corrections, persistent Owner login entry, a responsive four-step illustrated customer journey and 16 custom service catalogue SVG illustrations.
- Customer email/password, verification and password-recovery UI.
- Private owner dashboard wiring and role-specific notification/finance access controls; privileged staff RLS and dashboard reads require verified MFA assurance level AAL2.
- All 21 repository SQL migrations replay successfully from scratch in the isolated local Supabase CI environment, including forward-only SECURITY DEFINER search-path hardening. This is not evidence that production Supabase has been migrated.
- **152 pgTAP tests across 12 SQL test files passed** in PR #47 workflow run [#51380330007](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51380330007); both `validate` and `database-tests` jobs completed successfully. The database job replayed all 21 migrations from scratch, started the isolated Edge Runtime and passed fail-closed endpoint smoke tests. The validation job passed accessibility, DOM, CSP, authentication, MFA, owner-isolation, supplier-adapter and release-boundary checks. Earlier 99-assertion results are historical and superseded by this larger suite.
- Transaction-authentication storage exists for Argon2id PIN verifiers and WebAuthn public credentials. An atomic, service-role-only function now consumes a server-verified, order-bound challenge and creates one pending-payment order. PIN/passkey verification endpoints and customer confirmation are not implemented.
- CI also scans all migration-defined SECURITY DEFINER functions to require an explicit search_path beginning with pg_catalog; the signup and receipt trigger functions are hardened by forward migration 014. CI checks frontend syntax, accessibility/DOM contracts, browser CSP/configuration, PWA privacy, static links, deployment workflow, fail-closed Edge Function placeholders and role-isolated owner notification rendering. The database job starts the local Deno Edge Runtime, serves the three current functions and smoke-tests their expected 401/503 fail-closed responses.
- The local Edge Runtime v1.80.0 source declares Deno 2.1.4. Current SimpleWebAuthn 14.2.0 requires Deno 2.4+, while built-in Deno Argon2id requires Deno 2.9; neither is available in the local runtime. Hosted runtime remains unverified. See TRANSACTION_AUTH_RUNTIME_REVIEW.md.
- GitHub Pages release workflow is restricted to `main`, including manual dispatch. The latest verified deployment for the current `main` release completed successfully in run [#51540469467](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51540469467).

## VTUAgent integration progress — verified as of 2026-12-16

- PR #14 (read-only supplier catalogue Edge Function), PR #15 (website catalogue panel), PR #16 (catalogue error handling), PR #17 (transaction-safety specification and regression gate) and PR #18 (bounded streaming response and strict supplier-plan validation) are merged.
- The adult project operator deployed the read-only `vtuagent-data-plans` function in the production Supabase project. A signed-in website test returned **144 active data plans**. This verifies authenticated catalogue retrieval only.
- PR #16 and PR #18 contain the latest repository-side error handling and response validation. Redeployment of the latest Edge Function version in production Supabase has not been confirmed.
- PR #18 is merged after both `validate` and `database-tests` passed. It adds bounded streaming response reads, strict supplier-plan validation and a CI Edge Runtime smoke test. The latest function code still requires a separate production Supabase deployment, which is not confirmed.
- No supplier purchase, supplier-wallet debit, payment webhook, customer order creation, fulfilment, refund, successful receipt or payout has been verified or activated. The catalogue endpoint is GET-only and read-only.
- The website's successful Pages deployment does not deploy Supabase Edge Functions. Function deployments and secret configuration must be handled separately in the intended production Supabase project.

## Hard blockers before a real production launch

| Gate | Current status | Required completion |
|---|---|---|
| Customer purchase confirmation | REQUIRED / PARTIALLY IMPLEMENTED / NOT LIVE | The database can atomically consume a previously server-verified challenge; actual server-side Argon2id PIN or WebAuthn passkey verification, order-bound review preparation, throttling, credential recovery and full Android/browser tests are still required before checkout. See CUSTOMER_TRANSACTION_CONFIRMATION_IMPLEMENTATION.md. |
| Legal business/account holder | BLOCKED | Eligible adult/guardian must be the actual authorised account holder, complete identity/business checks and approve provider terms with qualified local advice. |
| Payment collection | DISABLED | Adult account holder selects an approved provider, completes onboarding and sandbox integration; implement signed webhook verification, idempotency, reconciliation and refunds. See [provider integration readiness](PROVIDER_INTEGRATION_READINESS.md) for the current Paystack and VTUAgent integration status (VTU.ng is an alternative research option) and sandbox acceptance matrix. |
| VTU / airtime / data | DISABLED | Contract with an approved aggregator; verify supported networks/products, pricing, fulfilment and failure/refund handling. |
| TV / electricity / broadband | DISABLED | Separate supplier approval and tested product coverage for each service. |
| Airtime-to-cash / payouts | DISABLED | Separate provider approval, fraud/risk controls, verified adult-owned business bank account and end-to-end payout tests. |
| Payout account security | BLOCKED / PARTIALLY RESTRICTED | Direct browser table access is revoked and covered by CI, but the legacy `account_number_encrypted` field still stores plaintext. Review the [payout-account encryption migration plan](PAYOUT_ACCOUNT_ENCRYPTION_PLAN.md); no speculative migration or payout activation is permitted. |
| Webhook processing | DISABLED | Implement provider-specific signature verification, timestamp/replay controls, schema validation, idempotent processing and reconciliation. |
| Owner role and MFA | NOT PROVISIONED | Adult account holder creates a dedicated MFA-protected identity, enrols/verifies an authenticator to reach AAL2, and provisions the first owner role through a trusted audited process. AAL1 staff sessions are denied by RLS. |
| MFA factor recovery/removal | PARTIAL | Owner workspace lists verified factors and permits removal only when another verified factor remains. Abandoned unverified setup cleanup, lost-device recovery and staff offboarding still require a tested trusted adult-admin process. |
| Production database | NOT MIGRATED | Back up and inspect the exact production project/history; review migrations 001–014 and apply once in dependency order with rollback/recovery plan. Do not rerun core migration 001 from 2026-12-05. |
| Email delivery | NOT VERIFIED | Configure approved production redirect URLs and reliable email delivery; test signup, verification, resend, reset, sign-out and session expiry. |
| Hosting/security headers | NOT VERIFIED | Adult owner approves deployment; verify HTTPS and response headers including HSTS, nosniff, frame-ancestors and least-privilege Permissions-Policy. |
| Customer policies/support | DRAFTS ONLY | Adult owner and qualified Nigerian counsel approve privacy, terms, refund, data-retention and support procedures/contact channels. |
| Manual QA | NOT COMPLETE | Test supported Android/desktop browsers, keyboard/screen reader, CSP/network errors, PWA install/update/offline, receipts and private dashboard. |
| Financial operations | NOT LIVE | Reconcile ledger, provider settlements, bank statements, reserves, supplier obligations, refunds and expenses before any withdrawal decision. |
| Production release | BLOCKED | Complete all applicable gates, obtain adult account-holder sign-off and review a release candidate. |

## Non-negotiable safety boundary

- Checkout, wallet funding, withdrawals, airtime-to-cash and supplier fulfilment remain disabled.
- The three Edge Function endpoints deliberately return HTTP 503 until their real integrations and controls exist.
- Never accept customer money or claim a transaction succeeded based on a browser response, screenshot, manual status edit or unverified webhook.
- An accounting estimate is not a live bank balance or proof that funds are withdrawable.
- Never put service-role keys, provider secrets, passwords, OTPs, BVN/NIN details or recovery codes in frontend code, issues or chat.
- A minor must not borrow an adult's identity or independently open regulated provider/banking accounts. The eligible adult must be the genuine account holder and operate those accounts.
- Passing CI does not certify the production host, production database, suppliers, payment providers or legal compliance.

## Release sequence

1. Adult account holder completes business, identity and provider approvals.
2. Review production hosting, Supabase project, secrets, database backup and migration history.
3. Apply approved migrations once to the intended production database and verify access controls.
4. Complete sandbox integrations for payment, supplier delivery, webhook verification, refunds and payouts; test failure, duplicate and reconciliation paths.
5. Complete browser/device/accessibility/security QA and approve legal/support documents.
6. Obtain the responsible account holder's explicit release approval for each regulated provider and financial operation. The static website shell is already deployed; this does not authorise enabling money movement.
7. Enable one service at a time only after its provider, security and end-to-end tests pass; monitor and reconcile before expanding.

**Current decision: the customer-facing website shell is published; keep all financial operations disabled.** Do not accept customer funds or represent the platform as a live VTU/payment service until the applicable provider, security, database, legal and end-to-end gates are independently completed.


## Verified release snapshot — 2026-12-16

This dated snapshot supersedes older PR-status statements above where they conflict. It does not change any production switch or activate financial operations.

- PR #20 (credential-storage database assertions) is merged. Merge commit: `9c58dc7962555ba90320ba0e1f613e080d7d3b28`. CI run #300 passed both `validate` and `database-tests`: https://github.com/sharpwhip-ltd/WhipSub/actions/runs/49719525499.
- PR #21 (documentation of PR #20 evidence) is merged. Merge commit: `2d5716297fbe68446d5d4b14e9ce6c44196a9367`. CI run #302 passed both `validate` and `database-tests`: https://github.com/sharpwhip-ltd/WhipSub/actions/runs/49720035334.
- PR #20's four added database assertions check accepted Argon2id-formatted storage, plaintext rejection, passkey public-credential storage and rejection of a second active PIN. They do not perform or prove cryptographic PIN/passkey verification.
- The repository's isolated local Supabase Edge Runtime remains v1.80.0 / Deno 2.1.4. The hosted production runtime has not been independently verified. No cryptographic library has passed the required compatibility and known-answer gates.
- The latest source for `vtuagent-data-plans` includes bounded response streaming and strict plan validation. Its production Supabase redeployment remains unconfirmed. The previously observed 144-plan response proves only authenticated, read-only catalogue retrieval.
- `create-order`, `payment-webhook` and `admin-update-order` remain fail-closed. No customer payment, supplier purchase, fulfilment, refund, successful receipt or payout is verified as live.
- Production database migration, provider approval, owner provisioning/MFA, payout-account encryption, email delivery, security-header verification, legal policy approval and end-to-end device/sandbox testing remain release gates.

**Release decision remains NO LIVE CHECKOUT and NO CUSTOMER FUNDS.** An authorised adult legal account holder must own and approve regulated provider, bank, production database and deployment operations. Never use a minor's identity or bypass provider eligibility.


## Progress correction — 2026-12-17

This update supersedes the older statements above that production deployment of the hardened read-only catalogue function was unconfirmed. The project operator reported that Supabase displayed “Successfully updated edge function” after deploying `vtuagent-data-plans`. The operator then signed in to WhipSub and confirmed that MTN, Airtel, Glo and 9mobile plans, sizes and prices appeared.

**Remaining catalogue issue:** the UI still displays “Validity not supplied”. The current official [VTUAgent Fetch Data Plans reference](https://docs.vtuagent.com/api-reference/vtu-agent-consumable-api/data/fetch-data-plans) explicitly documents a `validity` property in its plan example (for example, `30 days`). The repository adapter already reads only that documented `validity` property when it is a string of at most 60 characters; it deliberately does not infer aliases or durations. Therefore the unresolved issue is the actual authenticated account response: some or all returned plan objects may omit `validity`, return it in another type, or differ from the documentation example. Compare a fresh, redacted response with the documented schema before changing code. Never expose the API key or full customer data.

This is operator-reported deployment and UI evidence, not an independent source/version attestation. A fresh authenticated response and deployed-source comparison remain outstanding. The unauthenticated GET returning 401 is expected and authentication must remain enabled.

The function remains GET-only and read-only. This progress does not activate supplier purchases, customer orders, payment collection, webhook processing, fulfilment, refunds, receipts or payouts. All financial release gates remain in force; no customer funds may be accepted.


## Verified progress update — 2026-12-20 (PR #30)

PR #30 is merged at `157d3117f7aa68c5e20abaf5018349d3e9e69ae0`. The public owner entry links were removed, the frontend financial dashboard branch is limited to the designated owner role, and a forward migration was added to narrow financial table RLS reads to that role. GitHub Pages run #43 succeeded. This is repository/deployment evidence only: it does not prove the migration has been applied to production Supabase, that an owner identity has been provisioned, or that MFA and role-isolation checks have passed in the live project.

The next repository verification batch adds explicit pgTAP policy assertions for all ten tables covered by the owner-only migration. Production migration application remains an authorised adult operator task after backup, schema/history review and independent validation. All checkout, payment collection, supplier purchases, refunds, receipts and payouts remain disabled until their separate provider and transaction-safety gates are completed.


## Verified progress update — 2026-12-23 (PR #31 and Pages deployment)

- PR #31, **Verify owner-only financial RLS policies**, merged to `main` at `cad54793d259acbe84be496aee5ab964fbc3e60c`.
- The PR's final CI run [#50951943332](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/50951943332) completed successfully. Both `validate` and `database-tests` passed, including ten owner-only financial RLS policy assertions and isolated migration/pgTAP tests.
- GitHub Pages deployment run [#50952590784](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/50952590784) completed successfully for the merge commit. This verifies the Pages workflow, not production Supabase migration state or full browser QA.
- The owner-only RLS migration remains **not verified as applied to production Supabase**. Production backup, migration-history review, one-time application and live role-isolation verification remain outstanding.
- Owner identity provisioning and MFA/AAL2, payout-account encryption redesign, payment and supplier transaction implementation, refund/receipt verification, provider approvals and end-to-end QA remain release gates.

**Release decision remains unchanged: no live checkout, no customer funds, no live supplier purchases, no refunds and no withdrawals.**


## Verified repository update — 2026-12-23 (PRs #34–#38)

The following repository changes are merged to `main`, and their corresponding PR validation/database-test runs passed:

- **Customer account controls (PR #34):** authenticated customers can update their own profile and submit a deletion request; deletion itself remains a separately reviewed operation.
- **Guest lifecycle (PR #35):** guest-session token hashes are service-role-only, expiry is constrained/indexed, and expired-session cleanup is service-role-only.
- **Referral reward credit (PR #36):** a fixed ₦50 reward is credited idempotently only after the referred customer's order is marked successful; self-referral and duplicate credit are rejected.
- **Referral codes (PR #37):** each customer receives a private referral code; signup attribution ignores invalid, missing and self-referral codes without blocking signup.
- **Supplier validity diagnostics (PR #38):** the read-only VTUAgent catalogue reports how many plans actually include a validity value; missing validity is never fabricated.

GitHub Pages deployment runs **#50, #51 and #52** completed successfully. Run #52 deployed the documentation checkpoint commit. This confirms repository deployment only, not independent browser QA or hosted Supabase Edge Function deployment.

### Remaining release boundary

- The four new database migrations dated 2026-12-23 require production migration-history comparison, a verified backup/recovery plan and one-time application by the authorised adult project operator. Isolated CI migration tests do not prove the production database is migrated.
- Customer profile editing and deletion-request submission are not equivalent to verified account deletion.
- Referral code creation/attribution is not a cash reward; the ₦50 credit remains conditional on a qualifying successful order and the relevant trusted server-side call.
- VTUAgent validity diagnostics do not establish the supplier's missing validity field contract. Do not infer durations or enable supplier purchases.
- Visual/browser QA, hosted-function verification, owner provisioning/MFA, payout-account encryption, provider approval, payment webhook verification, supplier fulfilment, refunds, success receipts and withdrawals remain incomplete or unverified.

**Release decision: NO LIVE CHECKOUT, NO CUSTOMER FUNDS, NO LIVE SUPPLIER PURCHASES, NO REFUNDS AND NO WITHDRAWALS.** A green CI or GitHub Pages run is not production financial approval.


## Verified repository checkpoint — 2026-12-23 (latest main)

This checkpoint supersedes older migration-count and release-status statements above where they conflict. It records repository and GitHub evidence only; it is not a production Supabase or provider certification.

- Latest inspected `main` commit at this checkpoint: `30bb482d07640f4c54fb0dfaac8ea54bcd55988e` (readiness-document correction).
- GitHub Pages deployment run [#55](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51368047625) completed successfully for its parent commit. The subsequent documentation-only commit triggered Pages run [#56](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51368824493), which was queued at the time of this checkpoint; do not claim run #56 succeeded until rechecked. The website shell remains published at https://sharpwhip-ltd.github.io/WhipSub/.
- The repository currently contains **20 SQL migration files**. This count is now backed by PR #37's exact CI head commit `80b166fe391ece6a4d089e90a407929fb302d958`: its Git tree contains all 20 migrations and 11 SQL test files, and both the `validate` and `database-tests` checks completed successfully in run [#51349575645](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51349575645). The database workflow executes `supabase test db`, which replays migrations and runs pgTAP tests in an isolated local Supabase stack. This is repository CI evidence, not proof of production Supabase migration state.
- PRs #34–#38 are merged. Their repository changes cover customer profile/deletion requests, guest-session lifecycle hardening, post-success idempotent ₦50 referral credit, private referral codes/signup attribution, and read-only supplier validity diagnostics. Their PR validation/database-test runs were reported successful in the merged PR history.
- The latest checked repository has no open pull requests or open issues.
- The current Pages workflow validates the static frontend and selected security contracts, then deploys the `public/` directory. It does not deploy Supabase migrations or Edge Functions.
- The supplier catalogue remains read-only. The current validity diagnostic does not establish the correct supplier validity field or activate purchases.
- No verified repository change authorises live payments, customer checkout, supplier purchases, refunds, payout-account reads by browser users, or withdrawals.

### Remaining release blockers (unchanged)

1. Production Supabase migration history and schema must be inspected by the authorised adult operator after a verified backup. The 20 repository migrations must be reconciled with production history; never replay the core migration blindly.
2. The payout-account field named `account_number_encrypted` still contains plaintext according to the encryption plan. Browser access is revoked, but encryption and managed key lifecycle are not implemented.
3. Owner identity provisioning and MFA/AAL2 enrollment, role provisioning, and live role-isolation verification are not complete.
4. Customer PIN/passkey verification endpoints are not implemented. The atomic database challenge-consumption function is only the final boundary after trusted verification; it is not itself a PIN/passkey verifier.
5. Paystack signed webhook verification, payment initiation/verification, settlement reconciliation and refunds are not implemented or live.
6. VTUAgent purchase, fulfilment, timeout reconciliation, supplier webhook verification and refund handling are not implemented or live.
7. Production Edge Function deployment/version and secret configuration are not independently attested by the repository workflow.
8. Production email delivery, HTTP security response headers, supported-device/browser QA, accessibility walkthrough and approved legal/support policies remain unverified.

**Decision: website shell deployed; financial operations remain disabled.** Repository access cannot complete the external production tasks above. An eligible adult legal account holder must own and authorise regulated provider, banking and production operations. Do not accept customer funds or claim a completed purchase until the full provider, security, reconciliation and release gates pass.

## Verified repository checkpoint — 2026-12-23 (PR #39 and Pages run #59)

This checkpoint supersedes the preceding latest-main checkpoint where they conflict. It records GitHub repository and CI evidence only; it does not certify production Supabase, provider, legal or end-to-end operation.

- **Latest inspected `main` commit:** `9caea696c451e89e6ea487ccc2c07dde286ea4e9`, merge commit for PR #39.
- **PR #39 — Normalize blank VTUAgent data-plan validity values:** merged successfully. The adapter continues to accept only the documented `validity` field, rejects whitespace-only values as missing, trims valid strings, and does not infer aliases or durations.
- PR #39 branch-check run [#331](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51369500751) completed successfully. Both `validate` and `database-tests` jobs passed. The database job started the isolated local Supabase stack, smoke-tested fail-closed Edge Functions, replayed migrations and executed pgTAP tests. The validation job passed the frontend, security, supplier-adapter and validity-field contracts.
- GitHub Pages deployment run [#59](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51370522870) completed successfully for the current `main` commit. This verifies the Pages deployment workflow only; it does not deploy Supabase migrations or Edge Functions.
- The PR #39 change does not establish that VTUAgent's live authenticated response contains the documented `validity` field. A fresh redacted response from the actual account and independent deployed-function source/version comparison are still required before claiming the validity display is resolved.
- The supplier catalogue remains authenticated and read-only. No purchase, supplier debit, customer order, payment, fulfilment, refund or withdrawal capability was enabled by this change.
- The prior checkpoint's count of 20 repository SQL migrations and 11 SQL test files remains supported by PR #37's exact CI tree; PR #39 changed only the supplier adapter and its validation contract, not database migrations.

### Remaining production gates

All previously listed blockers remain in force: production migration-history/backup review and one-time migration application; payout-account encryption and managed key lifecycle; owner provisioning and MFA/AAL2; trusted PIN/passkey verification; Paystack payment and signed-webhook integration; VTUAgent purchase, fulfilment, reconciliation and refund integration; production Edge Function deployment/version attestation; email delivery; hosting security-header verification; approved legal/support policies; and full device/accessibility/end-to-end QA.

**Release decision remains unchanged: no live checkout, no customer funds, no supplier purchases, no refunds and no withdrawals.** GitHub CI and Pages success are not production financial approval.


## Verified repository checkpoint — 2026-12-23 (PR #40)

- **Latest inspected `main` commit at this checkpoint:** `dc5607271b9f654c30df3decbc3043b780e02826`, merging PR #41.
- PR #40 trims supplier validity strings in the customer-facing data-plan cards and uses the explicit unavailable label for whitespace-only or non-string values. It does not infer a validity alias or duration.
- Development CI run [#51371465116](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51371465116) passed both `validate` and `database-tests`, including isolated migration replay/pgTAP and frontend/supplier contract checks.
- GitHub Pages run [#51372697836](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51372697836) completed successfully on retry (attempt 2). Attempt 1 failed at artifact lookup after upload; retry deployment succeeded. Pages does not deploy Supabase migrations or Edge Functions.
- The repository contains 20 SQL migrations and 11 SQL test files. Their successful isolated CI replay is not proof that production Supabase has been migrated.
- The live VTUAgent response's validity-field content remains unverified. The catalogue remains authenticated and read-only; no purchases or money movement are enabled.

### Unchanged external blockers
Production migration-history/backup review and adult-authorised application; payout-account encryption and managed key lifecycle; adult owner provisioning and MFA/AAL2; trusted PIN/passkey verification; Paystack payment/webhook integration; VTUAgent purchases, fulfilment, reconciliation and refunds; hosted Edge Function/version attestation; email delivery; hosting security headers; approved legal/support policies; and full device/accessibility/end-to-end QA remain outstanding.

**Release decision remains NO LIVE CHECKOUT, NO CUSTOMER FUNDS, NO LIVE SUPPLIER PURCHASES, NO REFUNDS AND NO WITHDRAWALS.**


## Verified repository checkpoint — 2026-12-23 (PR #41)

- **Latest inspected `main` commit before this documentation update:** `dc5607271b9f654c30df3decbc3043b780e02826`, merging PR #41.
- PR #41 records PR #40's catalogue validity display fix and updates the release-boundary documentation. Its development CI run [#51372276242](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51372276242) completed successfully: both `validate` and `database-tests` passed.
- GitHub Pages run [#51372697836](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51372697836) succeeded on retry (attempt 2). Attempt 1 failed because the deploy action temporarily could not find the uploaded artifact; the retry completed successfully.
- The repository contains 20 SQL migrations and 11 SQL test files. CI migration replay/pgTAP tests run in an isolated local Supabase stack; this is not proof of production Supabase migration state.
- The read-only VTUAgent catalogue remains the only supplier integration. Missing validity values are not guessed. Payment, checkout, supplier purchase, fulfilment, refund and withdrawal operations remain disabled.

**Release decision: no live checkout, no customer funds, no supplier purchases, no refunds and no withdrawals until all external production, provider, security, legal, reconciliation and adult account-holder gates are independently completed.**


## Verified repository checkpoint — 2026-12-23 (PR #42)

- **Latest inspected `main` commit:** `fc94391202cd3a7f09cddaa29774c2bee43ea7f4`, merge commit for PR #42.
- PR #42 records PR #41's successful development validation/database-test run and successful GitHub Pages deployment run [#51373041487](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51373041487). Its own development workflow [#51373002869](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51373002869) completed successfully: both `validate` and `database-tests` passed, including isolated migration replay/pgTAP and fail-closed Edge Function smoke tests.
- The website shell deployment is verified for this commit only. GitHub Pages does not deploy production Supabase migrations or Edge Functions.
- The supplier integration remains authenticated, read-only VTUAgent catalogue access. VTU.ng remains an alternative research option, not the current supplier adapter. No supplier purchases, payment collection, fulfilment, refunds or withdrawals are enabled.
- The repository currently contains 20 SQL migrations and 11 SQL test files; isolated CI replay is not evidence that production Supabase has been migrated.

### Unchanged production blockers

Production migration-history and backup review; payout-account encryption/key lifecycle; adult owner provisioning and MFA/AAL2; trusted PIN/passkey verification; Paystack payment initiation and signed webhook verification; VTUAgent purchase/fulfilment/reconciliation/refund implementation; production Edge Function deployment/version attestation; email delivery; hosting security headers; approved legal/support policies; and full device/accessibility/end-to-end QA remain outstanding.

**Release decision remains unchanged: no live checkout, no customer funds, no supplier purchases, no refunds and no withdrawals.**


## Latest verified release checkpoint — 2026-12-24 (PRs #44 and #47)

This checkpoint supersedes older repository migration/test counts and deployment references above. It records GitHub repository and isolated-CI evidence only; it does not certify production Supabase, provider, legal or end-to-end operation.

- **Current verified main commit:** `bf05f246be88c98e8c74df1b197c8e6036f607bf` (PR #47 merge commit).
- PR #44 added migration `202612230005_support_ticket_input_guards.sql` and `support_ticket_guards.test.sql`, validating support-ticket input boundaries. The public Help Centre still clearly states that no verified contact channel or ticket submission is active.
- PR #47 enables the existing full `validate` and `database-tests` workflow on pushes to `main`, not only pull requests. Its CI run [#51380330007](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51380330007) passed both jobs.
- The repository contains **21 SQL migration files and 12 SQL test files**. The passing database job replayed all 21 migrations in an isolated local Supabase stack and completed **152 pgTAP tests** across the 12 files, plus authenticated/fail-closed Edge Function smoke tests.
- GitHub Pages deployment run [#51540469467](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51540469467) completed successfully for the current `main` commit. Pages deploys the static `public/` website only; it does not deploy Supabase migrations or Edge Functions.
- VTUAgent remains authenticated, bounded and read-only for catalogue retrieval. The documented validity field is displayed only when present; no supplier purchases, payment collection, fulfilment, refunds or payouts are implemented or enabled.

### Unchanged production blockers

Production Supabase migration-history/schema/backup review and authorised application; independent Edge Function source/version and secret attestation; eligible adult account-holder/provider approvals; Paystack payment initiation and signed webhook verification; VTUAgent purchase/fulfilment/reconciliation/refund implementation; PIN/passkey verification; payout-account encryption and managed key lifecycle; owner provisioning and MFA/AAL2; email delivery; hosting security headers; approved legal/support policies; and full device/accessibility/end-to-end QA remain outstanding.

**Release decision remains unchanged: website shell deployed; no live checkout, no customer funds, no supplier purchases, no refunds and no withdrawals.**

### Run 1 — customer-facing website experience
- Public, tab-local guest browsing has a 30-minute inactivity expiry and manual end control. It stores only a timestamp in sessionStorage and does not authenticate a user or expose private data.
- The server-side guest-session system is still not implemented; the guest_sessions table remains inaccessible to browser roles. This UI-only browsing mode is not a substitute for the planned backend guest-session service.

### Run 2 — service catalogue and provider readiness
- Added searchable data-plan catalogue with network filters and visible filtered-result counts.
- Frontend now displays the Edge Function's validity-supplied, validity-missing and validity-field-type diagnostics. Supplier-missing validity is never guessed.
- Added documented provider coverage notes for airtime, TV and electricity, explicitly marked as not activated pending account-tier/provider verification.
- Airtime-to-cash remains unavailable; no bank or phone details are collected and no payout path was enabled.
- All catalogue interactions remain read-only; no purchase, wallet debit or payment operation was added.


## Run 3 — payment and wallet foundation checkpoint (2026-12-26)

- Added a repository contract test for wallet constraints, unique ledger references, idempotent/append-only journal controls, provider-event deduplication, order-reference guards and finance-operation settlement gates.
- The wallet remains visibly inactive; funding and withdrawals remain disabled. The three financial Edge Function placeholders remain fail-closed and are not deployed in the current production Edge Function list.
- Production schema inspection found RLS on wallet, wallet-ledger, order and journal tables, with anonymous reads and customer writes denied and authenticated reads constrained by owner-only policies.
- Production migration history currently reports 12 entries while the repository contains additional order-verification/provider-event migrations. Production migration parity is not established; do not apply migrations until the adult project operator has reviewed a verified backup and reconciled schema/history.
- This run does not implement or activate payment initiation, signed webhooks, wallet credits/debits, supplier purchases, refunds or payouts. See `PAYMENT_WALLET_FOUNDATION.md`.

**Run 3 release decision: safe foundation and repository checks only; no live checkout, no customer funds, no wallet money movement, no supplier purchases, no refunds and no withdrawals.**


## Run 4 — PWA installation and offline safety (2026-12-26)

- Added a user-initiated **Install app** control. Supported browsers can show their native install prompt; browsers without that prompt receive manual Install app / Add to Home screen guidance.
- Added an accessible offline notice that clearly limits offline support to the cached public application shell. Sign-in, live plans, account data and services still require internet connectivity.
- Kept private/API responses outside the service-worker cache. The public shell remains network-first with a cached fallback.
- Bumped the public app asset version and service-worker cache to refresh the updated shell.
- Extended the production-readiness contract to check the install controls, fallback guidance, connection listeners and private-data cache boundary.

**Run 4 release boundary:** PWA installation and public-shell offline fallback only. No offline transactions, payments, private account data or supplier operations are enabled.


## Run 5 — controlled PWA update experience (2026-12-26)

- Added an accessible update notice when an already-installed service worker is replaced and takes control of an open page.
- The page does not force an automatic reload during an active session. The visitor chooses **Refresh WhipSub** to load the newly deployed application shell.
- First-time service-worker control does not show a false update message.
- Bumped the public shell cache to `whipsub-shell-v14` and the application script version so browsers request the updated frontend.
- Extended the production-readiness contract to check the update notice, controller-change handling, first-install suppression and explicit refresh action.

**Run 5 boundary:** this improves static-app update handling only. It does not change authentication, private-data caching, supplier access, checkout, payments, wallet funding, refunds or withdrawals. Real-device install/update testing remains required before production launch.


## Run 6 — PWA update contract repair (2026-12-26)

- Reconciled the production-readiness test with Run 5's actual frontend asset version (`pwa-update-1`) and service-worker cache (`whipsub-shell-v14`).
- Added explicit checks for the visible update message and first-controller detection, which prevents a false update prompt on initial install.
- Run 5's Pages deployment succeeded, but its development validation failed because the readiness test still expected Run 4's older asset/cache identifiers. The database-test job passed.
- This run changes the validation contract and release notes only; it does not alter customer data, authentication, provider access or financial operations.

**Run 6 boundary:** validation alignment only. Live checkout, customer funds, supplier purchases, refunds and withdrawals remain disabled.


## Run 7 — public service-status transparency (2026-12-26)

- Added a dedicated public `status.html` page linked from the homepage navigation and footer.
- The page distinguishes the published website shell from services that are not activated, states that the data catalogue is authenticated and read-only, and explicitly keeps checkout, wallet funding, refunds and withdrawals disabled.
- Clarified that signed-in, email-verified customers can submit private support requests, while a staffed response service and verified public email/phone channel have not been established.
- Disclosed that policy documents remain drafts and that the status page is manually maintained, not a live uptime monitor.
- Added static-page CSP/referrer-policy coverage, local-link checking and a dedicated release-boundary contract in development CI.
- No database migration, provider deployment, secret change, customer-data access, payment integration or money-movement capability was added.

**Run 7 boundary:** public information and automated disclosure checks only. No live checkout, customer funds, supplier purchases, refunds or withdrawals are enabled.


## Run 8 — support form clarity and submission guard (2026-12-26)

- Added live character counts for the 120-character subject and 4,000-character message limits.
- Connected each count to its field with accessible polite announcements for screen-reader users.
- Added a client-side duplicate-submit lock in addition to the disabled submit button, preventing rapid repeated event submissions while a request is pending.
- Reset the counters only after a successful ticket submission; failed submissions retain the customer's text for correction/retry.
- Repeated the warning not to include passwords, one-time codes, payment PINs, card details or full bank-account information.
- Added a dedicated CI contract for the field limits, accessibility references, counter wiring, success reset and submit lock.
- No support backend, database schema, staff reply workflow, payment operation or customer-data access policy was changed.

**Run 8 boundary:** support-form usability and duplicate-submit protection only. Customer support remains limited to the existing authenticated, email-verified private ticket path; staffed replies and public contact channels are not represented as active.


## Run 9 — public account-safety guidance (2026-12-26)

- Added a static Account Safety page with practical guidance for protecting passwords, verification links, one-time codes, payment PINs and recovery codes.
- Published the exact official WhipSub website address and warnings about lookalike links, unofficial social accounts, unknown app installs and impersonation.
- Repeated the current release boundary: checkout, wallet funding, supplier purchases and withdrawals are disabled; visitors must not transfer money to anyone claiming to activate them.
- Linked Account Safety from the homepage footer, Help Centre and public service-status page.
- Added automated assertions for the page's no-script/no-network policy, safety disclosures and navigation; added a deployment-time static-page gate.
- No account data, support-ticket content, secrets, provider settings, database schema, payment operation or money-movement capability was changed.

**Run 9 boundary:** public, static safety information only. This does not constitute legal policy approval, verified customer support staffing or financial-service activation.


## Run 10 — include Account Safety in static-page release checks (2026-12-26)

- Added `public/security.html` to the static-page Content Security Policy and referrer-policy contract, so its restrictive no-script/no-network policy is checked alongside the other public information pages.
- Added the Account Safety page to the static local-link and anchor scan, covering its links as well as links pointing to it from the other checked pages.
- Added both static-page security and local-link checks to the GitHub Pages deployment validation, so a release cannot publish if these checks fail even when development CI has not completed.
- Updated the release checkpoint with Run 9's verified commit and green workflow results.
- No frontend behaviour, customer data, authentication, database schema, supplier integration, provider settings, payment operation or money-movement capability changed.

**Run 10 boundary:** static-page security and navigation regression coverage only. Financial services remain disabled and production approval remains outstanding.


## Run 11 — historical CI and release checkpoint reconciliation (2026-12-27)

This documentation-only run reconciles the historical Runs 2, 3, 5 and 10 workflow records against GitHub Actions evidence. It does not change frontend behaviour, database schema, customer data, authentication, provider settings, Edge Functions, secrets or financial operations.

### Historical run outcomes

- **Run 2:** the first development workflow was cancelled when superseded. The follow-up development validation failed at the VTUAgent validity-field contract assertion; its Pages deployment succeeded. The later Run 10 validation job passed the current VTUAgent validity-field contract, so the historical failure is superseded by current-main CI evidence. The supplier's actual missing validity values remain a supplier-data issue and are not inferred.
- **Run 3:** frontend validation passed, but the isolated database job could not start its local Supabase stack because host port 54324 was already in use. Its Pages deployment succeeded. Subsequent isolated database-test jobs, including Run 10, completed successfully; the original port collision remains recorded as a historical environment failure, not a production database test.
- **Run 5:** the database-test job passed and Pages deployment succeeded, but validation failed at the production release-boundary assertion because the test expected the earlier PWA asset/cache identifiers. **Run 6** corrected the expected identifiers and controller/update assertions; Run 6 development checks and Pages deployment both passed.
- **Run 10:** development validation and isolated database tests both passed, and the Pages deployment completed successfully. Job-level evidence: [development checks #51992294632](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51992294632) and [Pages deployment #51992294701](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51992294701).

### Current release boundary

- The latest main commit entering Run 11 is 984b275110b9913583e51c79f56db9bbc06ad0fe.
- Runs 2, 3 and 5 retain their historical failure/cancellation records; they are not rewritten as successful. Later green checks provide current-main regression evidence for the repaired contracts.
- Run 11 changes this readiness record only. It does not activate checkout, wallet funding, customer debits, refunds, supplier purchases, fulfilment, airtime-to-cash or withdrawals.
- Production Supabase migration parity, adult account-holder/provider approval, secure payout-account encryption, owner provisioning/MFA, provider end-to-end tests, approved legal/support policies and device QA remain separate launch gates.

**Run 11 scope:** historical CI reconciliation and release documentation only. Financial operations remain disabled.


## Run 12 — customer dashboard, profile and account settings

Run 12 adds a structured customer account workspace to the existing mobile-first WhipSub dashboard. The account area groups identity and email-verification status, profile editing, password-reset email requests, referral-code sharing and privacy controls into clearly labelled panels. Profile validation is inline, associated with the field, and keeps the entered value available for correction. Password-reset requests and profile saves expose pending and recovery feedback.

The deletion control remains a **request for review**, protected by an app-owned confirmation dialog. It does not directly delete an authentication identity, profile, transaction, or retained record. Existing row-level security and customer ownership checks remain the source of access control; this run adds no database migration and does not change Supabase production state.

The account page continues to state the actual service boundary. Wallet funding, withdrawals, checkout, supplier purchases, fulfilment, refunds and other money movement remain disabled. Guest browsing remains public-only. No secrets or privileged credentials are added to browser code.

**Verification contract:** `scripts/check-customer-dashboard-contract.mjs` checks required account controls, unique DOM IDs, accessible profile validation, password-reset behavior, customer-scoped profile updates, deletion-request-only behavior and responsive/reduced-motion styles. It is wired into both development validation and the Pages pre-deployment checks. Passing CI verifies repository contracts and deployment, not real-browser accessibility, production Supabase migration parity, account deletion completion or live financial readiness.


## Run 13 — password recovery and guest-session foundation (2026-12-27)

The repository now includes a stateless guest-session Edge Function and browser integration. The function signs short-lived, 30-minute public-browsing tokens with HMAC-SHA-256, validates and refreshes them, and refuses to operate unless a 32-character-or-longer signing secret and an exact origin allowlist are configured. It stores no token, IP address, or guest profile in the database. The token is not an authentication credential and must never authorise access to customer records, supplier plans, orders, wallets, support, or financial operations.

The browser stores the token only in tab-scoped session storage, refreshes it while activity continues, and falls back to clearly labelled local-only guest browsing if the server function is unavailable. The existing `guest_sessions` table remains locked and unused; no production migration was added.

The existing password-recovery flow was already present in the customer auth interface. Run 13 adds regression assertions for the recovery redirect, `PASSWORD_RECOVERY` handling, password confirmation, minimum length and Supabase Auth password update. This does not replace live email-delivery and recovery-link testing.

**Production status: NOT DEPLOYED / NOT CONFIGURED.** An adult project operator must configure `GUEST_SESSION_SIGNING_SECRET` (at least 32 random characters) and `GUEST_SESSION_ALLOWED_ORIGINS` (exactly `https://sharpwhip-ltd.github.io` for the current public site, with any additional origins explicitly reviewed), then deploy only this Edge Function and verify its configured response. Do not put the signing secret in the website, repository, or chat. Until then, the UI intentionally remains local-only. No database migration, customer-data access, supplier action, payment, wallet operation, or money movement is enabled.
