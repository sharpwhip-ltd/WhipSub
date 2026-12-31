# WhipSub Runs 8–10 — accessibility, database security and handover

**Review date:** 29 December 2026  
**Scope:** repository-only changes and read-only production inspection.  
**Release decision:** NOT READY FOR LIVE TRANSACTIONS.

## Run 8 — mobile, PWA and accessibility

- Added a consistent visible focus ring for links, buttons, form controls, disclosure summaries and other keyboard-focusable elements.
- Raised catalogue filter and mobile navigation touch targets to a 44px minimum.
- Added regression checks for the mobile viewport, keyboard focus and touch-target baselines.
- Fixed a service-worker offline-cache mismatch: versioned asset URLs such as app.js?v=... previously did not match the unversioned pre-cache entries. Shell assets are now stored and retrieved by normalized same-origin pathname, and the shell cache version is bumped to whipsub-shell-v21.
- Added regression tests proving versioned JavaScript and stylesheet assets remain available from the offline shell cache. Private API responses and non-GET requests remain uncached.
- CI run #482 passed the accessibility, mobile/PWA, static security and consolidated handover contracts.

## Run 9 — database and security review

### Repository hardening

- Run 7 receipt, referral and trigger SECURITY DEFINER routines now use an empty search_path; application objects remain schema-qualified.
- The migration revokes all direct table privileges (including INSERT/UPDATE/DELETE/TRUNCATE/TRIGGER/REFERENCES) from PUBLIC, anon, authenticated and service_role on customer receipts, referral rewards, wallets and wallet ledger.
- Only the intended read access is re-granted to authenticated customers and the trusted service role. Receipt creation and referral eligibility continue through their dedicated service-role-only SECURITY DEFINER functions.
- Wallet mutation and referral reward disbursement remain unavailable. The migration is repository-only and is not applied to production.

### Production inspection — read only

- Supabase project is active and healthy on PostgreSQL 17.12.
- All 20 inspected public base tables have RLS enabled. The read-only production count found zero provisioned admin_users, zero customer receipts and zero referral reward rows.
- Owner/admin and customer policies exist on the inspected sensitive tables; the customer receipt, referral reward, wallet and wallet-ledger policies are read-oriented.
- Production migration history contains 12 entries and is missing the order payment/supplier evidence migrations required by Run 7. The production orders table has none of the six required evidence columns: payment_provider, payment_provider_reference, payment_verified_at, supplier_provider, supplier_reference, supplier_delivered_at. Run 7 cannot safely be applied there.
- Production validate_customer_receipt_order() is SECURITY DEFINER with search_path=public; this is a hardening item that remains unresolved in production. Its current grant state also permits service-role execution.
- Production currently grants service-role direct write privileges on customer_receipts, referral_rewards, wallets and wallet_ledger. anon and/or authenticated retain unnecessary table-control privileges such as TRUNCATE, TRIGGER or REFERENCES on some of those tables. These findings are recorded for a separately backed-up, reviewed production remediation; no permissions were changed.
- get_or_create_my_referral_code() is callable by authenticated users and checks auth.uid(); this appears to be an intentional customer function. has_admin_role(text[]) is callable by authenticated users for RLS policy evaluation and checks AAL2 plus the admin role table. Both remain on the production follow-up list for source-level review and tighter search-path hardening.
- post_financial_journal(...) is service-role-only and uses a SECURITY DEFINER routine. Its source and grant were inspected; no financial journal operation was invoked.
- Security advisor warnings remain: two authenticated-callable SECURITY DEFINER functions and leaked-password protection disabled. Performance advisor reports 12 unused indexes; these informational notices are not grounds for dropping indexes without workload evidence.
- No user rows, wallet balances, payout details, provider secrets or private customer records were queried.

## Run 10 — regression and handover

- Added one consolidated CI contract for the PWA, accessibility and database privilege safeguards.
- Full CI run #482 passed both jobs: validation PASS; isolated database tests PASS. The database suite reported 13 SQL test files, 187 pgTAP assertions, Result: PASS; Edge Function smoke tests also passed.
- Expanded receipt and referral pgTAP assertions to cover direct table-control privileges, not only ordinary DML.
- The existing full CI workflow also runs syntax, CSP, RLS/pgTAP, service-worker privacy, Edge Function fail-closed and production-readiness contracts.

## Production boundary and remaining blockers

**PRODUCTION SUPABASE WAS NOT CHANGED.**

Payment, supplier purchase, wallet credit and payout remain disabled. No live payment or supplier operation was attempted. No PR was merged.

Before any live launch, an adult account owner must coordinate a verified backup and restore/rollback plan, reconcile production migration history and schema drift, review and apply least-privilege production grants, harden the remaining SECURITY DEFINER functions, provision and verify the owner/admin account, complete provider/KYC approvals, and complete end-to-end test-mode payment and supplier verification. Only then can a separate release review consider enabling transactions.

## Master tracker

| Area | Status | Evidence / remaining action |
|---|---|---|
| Run 8 mobile/PWA/accessibility changes | VERIFIED PASS | CI run #482: validation job passed |
| Run 9 repository database hardening | VERIFIED PASS | CI run #482: 13 SQL files, 187 pgTAP assertions passed |
| Run 9 production security review | Read-only review complete | Production grants and validator remain unresolved; no DDL applied |
| Run 10 regression and handover | VERIFIED PASS | CI run #482: full validation and database jobs passed |
| Production migration reconciliation | Blocked | Missing prerequisite order evidence migrations/columns |
| Backup and restore proof | Not verified | Adult owner must arrange and verify |
| Owner/admin provisioning | BLOCKED | Read-only production count confirms admin_users has zero rows |
| Paystack/provider live approval | Not verified | Adult owner/provider actions required |
| Live payments, purchases, wallet credit and payouts | Disabled | Must remain disabled pending separate release approval |
