# WhipSub release operator checklist

**Snapshot date:** 2026-12-16  
**Release decision:** CUSTOMER CHECKOUT, PAYMENT COLLECTION, SUPPLIER PURCHASES, REFUNDS, SUCCESS RECEIPTS AND PAYOUTS MUST REMAIN DISABLED.

This checklist separates repository work from actions that require the genuine adult legal account holder, provider access, production access or independent review. A green GitHub Actions run is not evidence that production providers or the production database are ready.

## A. Repository and CI evidence

- [x] PR #14–#22 merged. PR #22 refreshed the production-readiness snapshot; merge commit: `6764823c412a8765e6cc27094da54c3a57875146`.
- [x] PR #21 validation and isolated database jobs passed.
- [x] PR #22 documentation validation passed.
- [x] PR #24 release operator checklist merged at `9fedd275a337f3d1637d19f795fc915ef884268c`; CI run #306 passed both `validate` and `database-tests`: https://github.com/sharpwhip-ltd/WhipSub/actions/runs/49884900741.
- [x] PR #23 was closed unmerged because its branch had diverged; its checklist was recreated cleanly in PR #24.
- [x] Credential-storage constraints are tested. These tests do not implement PIN hashing or passkey verification.
- [x] `create-order`, `payment-webhook` and `admin-update-order` remain fail-closed.
- [x] VTUAgent catalogue endpoint is GET-only, authenticated and read-only.
- [x] PR #26 fixed GitHub Pages artifact naming so reruns use a unique artifact name; validation and isolated database tests passed.
- [x] GitHub Pages deployment run #32 initially failed, but retry run #33 succeeded.
- [x] Latest GitHub Pages deployment run #34 succeeded: https://github.com/sharpwhip-ltd/WhipSub/actions/runs/49886760131. All six deployment steps passed and artifact `github-pages-49886760131-1` was created.
- [ ] The latest deployed website has not yet had independent visual and end-to-end browser QA; a successful Pages workflow proves deployment, not full product correctness.

## B. Adult account-holder and provider gates

These steps require the genuine eligible adult account holder. Do not use a minor's identity or another person's identity without their genuine legal authority.

- [ ] Confirm Paystack account review, eligibility, business details, fees and approved operating status directly in Paystack.
- [ ] Confirm VTUAgent API terms, business eligibility, purchase permissions, wallet rules, support and documented sandbox availability directly with VTUAgent.
- [ ] Confirm which payment and supplier sandbox environments are available. Do not test by making a live customer purchase.
- [ ] Keep all API keys in the relevant provider's approved server-side secret store. Never commit or share secrets.
- [ ] Confirm production Supabase project, backup, migration history and access ownership before any production database change.

## C. Runtime and transaction-authentication gates

- [ ] Confirm the hosted Supabase Edge Runtime/Deno version from actual hosted function logs; do not infer it from local CI.
- [ ] Select maintained, pinned Argon2id and WebAuthn libraries compatible with the verified hosted runtime.
- [ ] Review package provenance, maintenance, licence, transitive dependencies, permissions and memory/runtime limits.
- [ ] Add known-answer tests and positive/negative tests inside the same Edge Runtime used for functions.
- [ ] Implement server-side PIN verification, passkey assertion verification, origin/RP-ID/user-verification checks, challenge expiry, replay rejection, rate limits, lockout and recovery.
- [ ] Only trusted server code may mark an order-bound challenge verified.
- [ ] Test cross-user isolation, altered order snapshots, stale prices, duplicate requests and concurrent retries.

## D. Payment, supplier, refund and receipt gates

- [ ] Implement server-created payment intents bound to immutable server-priced orders.
- [ ] Verify provider webhook signatures over the required raw payload and independently verify the payment with the provider.
- [ ] Enforce exact merchant, reference, amount, currency, final status and idempotency checks.
- [ ] Implement supplier fulfilment only after payment verification, with stable idempotency and timeout reconciliation.
- [ ] Verify supplier webhook signatures and authoritative final fulfilment status.
- [ ] Implement refund/reversal states and reconcile them against provider records.
- [ ] Issue an immutable success receipt only after both payment and supplier fulfilment are independently confirmed.
- [ ] Test duplicate, replay, timeout, pending, failed, reversed, partial-refund and contradictory-event cases in sandbox.

## E. Owner, privacy and production controls

- [ ] Provision the genuine adult owner identity using a trusted audited process and enforce verified MFA/AAL2.
- [ ] Review legacy payout account data: the column name `account_number_encrypted` does not prove encryption; browser access is revoked, but the existing value may be plaintext.
- [ ] Approve and test a managed encryption/key lifecycle before migrating payout data. Keep payouts disabled until migration and restore tests pass.
- [ ] Review production SMTP, signup verification, password reset, redirect URLs and session expiry.
- [ ] Review privacy, terms, refund policy, retention and customer-support wording with the responsible adult and qualified local adviser.
- [ ] Verify hosting security headers and complete real Android/browser accessibility and functional QA.
- [ ] Complete an end-to-end sandbox acceptance report and adult-owner release sign-off before any controlled live pilot.

## Current verified boundary

The GitHub Pages workflow has successfully deployed the current repository revision, and the authenticated VTUAgent catalogue is read-only. The earlier signed-in catalogue test returned 144 active data plans, but that does not prove purchase permissions, provider wallet funding, supplier fulfilment or refunds. The latest hardened catalogue function still needs a separate production Supabase redeployment; GitHub Pages deployment does not deploy Edge Functions.

**Never mark a gate complete from a screenshot of a UI alone. Record the exact test, environment, timestamp, result and reviewer. If any gate is unknown or fails, keep the related financial operation disabled.**


## Verified progress update — 2026-12-17

This update supersedes the older statement above that the latest hardened catalogue function still awaited deployment.

- [x] **Production read-only catalogue function redeployed:** the project operator reported that Supabase displayed “Successfully updated edge function” for `vtuagent-data-plans` after deploying the latest function updates. This is operator-reported deployment evidence; the GitHub Pages workflow is separate.
- [x] **Signed-in catalogue display checked by the operator:** MTN, Airtel, Glo and 9mobile plans, sizes and prices appeared in WhipSub.
- [ ] **Supplier validity mapping remains blocked:** the catalogue displayed “Validity not supplied”. Do not guess supplier JSON fields. Await VTUAgent documentation or a technical-team response confirming the exact field and whether it is optional.
- [ ] **Independent deployment verification remains open:** capture a fresh authenticated function response and confirm deployed source/version against the repository commit. Do not expose API keys or customer data.
- [ ] **Independent visual and end-to-end browser QA remains open.**

The observed unauthenticated GET returned HTTP 401, which is expected for the protected endpoint and must not be “fixed” by disabling authentication. The catalogue endpoint remains read-only. No purchase, payment, fulfilment, refund, receipt or payout capability is activated by this deployment.

**Current release decision remains NO LIVE CHECKOUT and NO CUSTOMER FUNDS.**


## Verified progress update — 2026-12-17 (PR #28)

- [x] Added `scripts/check-vtuagent-validity-contract.mjs` to guard the supplier validity contract: only a bounded string from the documented `plan.validity` field is accepted; absent or invalid values remain unavailable in the UI.
- [x] Added the validity-contract check to the development/PR CI workflow.
- [x] PR #28 merged to `main`: https://github.com/sharpwhip-ltd/WhipSub/pull/28. Merge commit: `6f80ec1b99575bbe63ddd53ba619314902e84421`.
- [x] CI run #310 passed both `validate` and `database-tests`: https://github.com/sharpwhip-ltd/WhipSub/actions/runs/50141141365.
- [ ] VTUAgent still has not confirmed the exact validity field/response contract. The regression guard prevents guessing; it does not create supplier data.
- [ ] Production visual/browser QA and independent hosted-function verification remain open.

This is repository/CI progress only. It does not enable checkout, payments, supplier purchases, refunds, receipts or payouts. The release decision above remains unchanged.


## Verified progress update — 2026-12-17 (PR #29)

- [x] Restricted `payment-webhook` and `admin-update-order` to POST requests; unsupported methods return HTTP 405.
- [x] Kept both financial endpoints fail-closed for POST requests with their explicit not-configured responses; no provider calls or financial mutations were enabled.
- [x] Added endpoint contract assertions and CI smoke tests for GET 405 / POST 503 behavior.
- [x] PR #29 merged to `main`: https://github.com/sharpwhip-ltd/WhipSub/pull/29. Merge commit: `b82dc051a33ea20c642d326275196c35b66c0da5`.
- [x] CI run #50143721381 passed both `validate` and `database-tests`: https://github.com/sharpwhip-ltd/WhipSub/actions/runs/50143721381.
- [ ] PIN/passkey verification, payment integration, supplier purchases, fulfilment, refunds, receipts and payouts remain unimplemented or unverified. Keep all related financial operations disabled.

This is repository/CI progress only. It does not prove production-provider readiness or authorize live customer funds.

## Final planned build checkpoint — 2026-12-17 (PR #29 and Pages run #41)

- [x] PR #29 is merged to `main` at `b82dc051a33ea20c642d326275196c35b66c0da5`.
- [x] PR #29 CI run #50143721381 completed successfully: both `validate` and `database-tests` passed, including isolated Edge Runtime smoke tests and migration/pgTAP execution.
- [x] The documentation update is on `main` at `95535812a77490f8d6dbba25e738711cc6d67925`.
- [x] GitHub Pages deployment run #41 completed successfully: https://github.com/sharpwhip-ltd/WhipSub/actions/runs/50145116998.
- [ ] Independent visual and end-to-end browser QA is still outstanding; a green Pages deployment only verifies the deployment workflow.
- [ ] Hosted Supabase Edge Function version, production database migration state, runtime compatibility, provider approval, PIN/passkey verification, payment/supplier/refund/payout flows and adult-owner release sign-off remain unverified or blocked as detailed above.

**Final planned repository build checkpoint:** repository CI and Pages deployment evidence are complete for this batch. **Production launch is not approved.** Keep customer checkout, payment collection, supplier purchases, refunds, success receipts and payouts disabled until every applicable gate is independently tested and signed off by the genuine adult account holder.


## Verified progress update — 2026-12-20 (PR #30 owner access checkpoint)

- [x] PR #30 merged to `main` at `157d3117f7aa68c5e20abaf5018349d3e9e69ae0`: premium 3D/glass visual styling, public owner-entry links removed, frontend financial view restricted to the designated `owner` role, and a forward migration for owner-only financial RLS.
- [x] GitHub Pages deployment run #43 succeeded for that commit: https://github.com/sharpwhip-ltd/WhipSub/actions/runs/50150859875.
- [x] The owner-only migration is present in the repository as `supabase/migrations/202612170001_owner_only_financial_access.sql`.
- [ ] The migration has **not** been verified as applied to the production Supabase database. It must be reviewed against the actual project, backed up, checked against migration history and applied once by the authorised adult project operator.
- [ ] The new PR adds ten explicit CI assertions for the owner-only RLS policies across wallet, ledger, audit, webhook, financial account, journal, provider receipt, finance-operation and owner-notification tables.
- [ ] Production owner provisioning, MFA/AAL2 enrolment, independent role-isolation tests, provider approvals, payment/supplier transaction flow and payout encryption remain open.
- [ ] The website still has no authorised live checkout or withdrawal capability. Do not enable customer money movement based on frontend role hiding or a successful Pages deployment.

**Current release decision remains NO LIVE CHECKOUT, NO CUSTOMER FUNDS, NO LIVE SUPPLIER PURCHASES AND NO WITHDRAWALS.**


## Verified progress update — 2026-12-23 (PR #31 and Pages deployment)

- [x] PR #31 merged to `main` at `cad54793d259acbe84be496aee5ab964fbc3e60c`.
- [x] CI run [#50951943332](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/50951943332) passed both `validate` and `database-tests`, including owner-only RLS policy assertions and isolated database migration/pgTAP tests.
- [x] GitHub Pages deployment run [#50952590784](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/50952590784) completed successfully for the PR #31 merge commit.
- [ ] Production Supabase owner-only migration application and live role-isolation verification remain outstanding.
- [ ] Adult owner provisioning and MFA/AAL2, payout-account encryption, provider approvals, payment/supplier/refund/receipt implementation and end-to-end QA remain outstanding.

The successful CI and Pages runs do not activate or authorise checkout, customer funds, supplier purchases, refunds, success receipts or payouts. Keep all financial operations disabled until their separate release gates pass.


## Verified progress update — 2026-12-23 (PRs #34–#38 and Pages runs #50–#51)

- [x] PR #34 added authenticated customer profile editing and a reviewed account-deletion request flow; CI run #324 completed successfully.
- [x] PR #35 hardened guest-session expiry, token-hash access and service-role cleanup; CI run #325 completed successfully.
- [x] PR #36 added an atomic, idempotent ₦50 referral reward credit that is callable only by trusted server code after an order is independently marked successful; CI run #326 completed successfully.
- [x] PR #37 added private referral codes, safe signup attribution and customer code display/copy; CI run #330 completed successfully.
- [x] PR #38 added supplier-validity coverage diagnostics while keeping the VTUAgent catalogue read-only; CI run #329 completed successfully.
- [x] GitHub Pages deployment run #50 succeeded for PR #38's merge commit.
- [x] GitHub Pages deployment run #51 succeeded for PR #37's merge commit; the deploy job's checkout, frontend validation, Pages configuration, upload and deploy steps all passed.
- [ ] The newly merged database migrations still require production migration-history comparison, backup and one-time application by the authorised adult project operator. CI's isolated database tests do not prove production migration state.
- [ ] The latest deployed website still requires independent visual and end-to-end browser QA.
- [ ] The VTUAgent validity diagnostics report supplier-field coverage; they do not supply missing validity values. Do not infer plan validity or enable purchases.
- [ ] Referral rewards remain pending until a referred customer's order is independently successful. No checkout, payment collection, supplier purchase, refund, payout or withdrawal flow is activated by these PRs.

The successful PR CI and Pages runs are repository/deployment evidence only. The release decision remains **NO LIVE CHECKOUT, NO CUSTOMER FUNDS, NO LIVE SUPPLIER PURCHASES, NO REFUNDS AND NO WITHDRAWALS** until the applicable production, provider, security and end-to-end gates are independently passed.


## Documentation checkpoint — 2026-12-23

- [x] Updated `PRODUCTION_READINESS.md` to record the merged PR #34–#38 capabilities and their limits.
- [x] Recorded the current production blockers: production migration verification, independent browser QA, provider contract/approval, transaction authentication, payment/supplier/refund/receipt implementation and payout security.
- [x] GitHub Pages deployment run #52 completed successfully for the prior checklist update.
- [ ] The current documentation-only commit must complete its own Pages deployment; that deployment will not deploy Supabase Edge Functions or migrate the production database.

No financial capability is enabled by this documentation update. The no-live-checkout/no-customer-funds release boundary remains in force.


## Verified repository checkpoint — 2026-12-23 (PR #40)

- [x] PR #40 merged to `main` at `4080567b4ce8ff313369b87c5b6c8a2ae6ecff5c`.
- [x] Development workflow run [#51371465116](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51371465116) completed successfully: both `validate` and `database-tests` passed.
- [x] Supplier validity text is trimmed in the customer-facing catalogue; whitespace-only and non-string values display as unavailable. No guessed supplier fields or durations were introduced.
- [ ] Pages deployment run [#51372074946](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51372074946) must complete successfully before recording the latest frontend as deployed.
- [ ] The current repository contains 20 SQL migrations and 11 SQL test files. Isolated CI migration replay does not certify production Supabase migration state.

**Operational boundary unchanged:** no live checkout, payment collection, supplier purchases, refunds, successful receipts or payouts until every external provider, production security, legal, reconciliation and adult-account-holder release gate is independently completed.


## Verified repository checkpoint — 2026-12-23 (PR #41)

- **Latest inspected `main` commit before this documentation update:** `dc5607271b9f654c30df3decbc3043b780e02826`, merging PR #41.
- PR #41 records PR #40's catalogue validity display fix and updates the release-boundary documentation. Its development CI run [#51372276242](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51372276242) completed successfully: both `validate` and `database-tests` passed.
- GitHub Pages run [#51372697836](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51372697836) succeeded on retry (attempt 2). Attempt 1 failed because the deploy action temporarily could not find the uploaded artifact; the retry completed successfully.
- The repository contains 20 SQL migrations and 11 SQL test files. CI migration replay/pgTAP tests run in an isolated local Supabase stack; this is not proof of production Supabase migration state.
- The read-only VTUAgent catalogue remains the only supplier integration. Missing validity values are not guessed. Payment, checkout, supplier purchase, fulfilment, refund and withdrawal operations remain disabled.

**Release decision: no live checkout, no customer funds, no supplier purchases, no refunds and no withdrawals until all external production, provider, security, legal, reconciliation and adult account-holder gates are independently completed.**
