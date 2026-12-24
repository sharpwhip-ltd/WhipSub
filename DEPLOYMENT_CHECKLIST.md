# WhipSub deployment checklist

## Current repository status — main branch
- [x] CI checks local links, static assets and in-page anchors across all published HTML pages
- [x] Responsive frontend foundation
- [x] Premium hero treatment, sticky glass navigation, refined service cards and responsive catalogue controls
- [x] Customer-facing launch FAQ explains disabled purchases, verified delivery receipts, wallet status, service availability and safe support expectations
- [x] Wallet card now states Not activated and clearly says funding and withdrawals are disabled
- [x] Footer navigation links to services, transactions, FAQs and support
- [x] Open Graph title, description, type and image metadata added
- [x] Client-side service search and category filters; catalogue remains informational and does not activate purchases
- [x] Dashboard style compatibility layer
- [x] Proposed extended service catalogue (all items disabled pending verification)
- [x] PWA manifest and service worker
- [x] CI validates PWA install scope, icon assets, and service-worker request/cache isolation
- [x] Supabase auth client integration (requires project config)
- [x] Core database schema and RLS
- [x] Safe server-side endpoints that fail closed
- [x] Existing Supabase project connected; original core migration applied once (do not rerun)
- [x] All 21 repository migrations replay successfully in the isolated local Supabase CI database; all 12 SQL test files pass (152 pgTAP tests) in PR #47 workflow run [#51380330007](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51380330007). This is isolated CI evidence, not production migration approval.
- [ ] Apply reviewed migrations to the intended production project only after eligible-adult approval, backup, project/history confirmation and production-specific review
- [ ] Customer receipt and all subsequent migrations reviewed and applied only after exact production history/backup review



- [ ] An eligible adult must review all 20 migrations against the exact production migration history, confirm backup/recovery, and approve any production application. Local CI replay does not change production.




- [ ] Refund requests verified against original successful order and capped at original amount
- [ ] Refund/expense approval tested with requester/reviewer separation
- [ ] Settlement confirmation tested only with owner-authorised verified provider evidence
- [ ] Finance operation requests and decisions appear in restricted audit logs
- [ ] Provider-event reconciliation view checked for unmatched events and journals
- [ ] Ledger posting function tested for balanced entries, duplicate events and idempotency-key conflicts
- [ ] Successful-order guard tested to reject payment-only, supplier-only and unverified orders
- [ ] Verified payment and supplier evidence cannot be edited or replaced after first recording
- [ ] Order status and evidence transitions appear in restricted audit logs
- [ ] Provider event registry tested for duplicate delivery, payload-digest mismatch and concurrent claims
- [ ] Expired event lease can be reclaimed and old claim token cannot complete the event
- [ ] Raw webhook payloads and provider secrets are not stored in event registry
- [ ] Financial reports reconciled against verified provider settlements and bank statements
- [ ] Daily/monthly revenue, supplier costs, fees, refunds, expenses and reserves reconciled
- [ ] Available cash independently reconciled before any payout decision
- [ ] First owner role provisioned securely by eligible adult through trusted admin process (see OWNER_ONBOARDING.md)
- [ ] Private owner dashboard verified to appear only for authorised roles
- [ ] Owner/finance financial cards and daily reports tested against RLS
- [ ] Admin/support notification-only access tested against RLS
- [ ] Admin role policies tested with owner, finance, support and ordinary customer accounts
- [ ] Owner notifications tested with verified source events and role isolation
- [ ] Payout account storage replaced with real encryption before any owner withdrawal dashboard access
- [ ] Customer receipt history RLS test (supabase/tests/customer_receipt_access.test.sql) passes in CI for two separate customer accounts and client-write denial
- [ ] Service catalogue layout and all 16 proposed cards tested on mobile and desktop
- [ ] Receipt creation tested only after verified payment and supplier delivery
- [ ] Print/save PDF and WhatsApp receipt sharing tested
- [x] Password-reset request and password-update UI implemented with Supabase recovery flow
- [ ] Configure the published site URL in Supabase Auth redirect allowlist and test reset-email delivery end to end
- [ ] Email verification configured and tested
- [ ] Production hosting configured with HTTPS
- [x] GitHub Pages deployment succeeded for merged `main` commit `bf05f246be88c98e8c74df1b197c8e6036f607bf` in run [#51540469467](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51540469467).
- [ ] Approved payment provider integrated and sandbox-tested
- [x] VTUAgent authenticated read-only data-plan catalogue endpoint and customer catalogue integration are present; supplier purchases and fulfilment are not implemented.
- [ ] TV/electricity providers integrated and tested
- [ ] Airtime-to-cash and bank payout provider approved and integrated
- [ ] OTP/SMS provider configured if phone OTP is required
- [ ] Admin role assignment and audit workflow tested (no client-side role escalation)
- [ ] Fraud controls, limits, reconciliation and support processes tested
- [ ] Legal/compliance and provider terms reviewed by eligible adult account holder
- [ ] Production launch approval


## Historical local CI validation completed on 2026-12-09 — not production approval
- [x] Fresh disposable local Supabase database replayed the core migration and all nine new migrations in timestamp order. This is not an application to the connected production database.
- [x] pgTAP suite passed: 39 financial/permission assertions, 12 runtime role/MFA-isolation assertions and 3 customer-receipt ownership/write-denial assertions (54 total).
- [x] Owner, finance, support and ordinary-customer notification visibility tested using disposable local identities.
- [x] Owner/finance access to financial-account definitions and support/customer denial tested under authenticated RLS.
- [x] Frontend syntax, protected dashboard wiring and migration-presence checks passed in GitHub Actions.
- [x] GitHub Pages deployment job is restricted to `refs/heads/main`, including manual dispatch; development branches cannot be published through that workflow.
- [x] Browser configuration uses a public Supabase publishable key only; privileged service-role/provider secrets are not placed in frontend files.
- [x] Password-reset request and password-update UI added; Supabase redirect allowlisting and real email delivery still require configuration and end-to-end testing.
- [x] Customer receipt RLS test (two separate customers plus client-write denial) passed in CI.
- [x] Mobile breakpoints and narrow-screen layout rules are covered by source-level CI checks; actual device/browser visual QA remains outstanding.
- [x] Password recovery controls and Supabase recovery events are implemented; auth-state refreshes are deferred until after event callbacks return; production redirect allowlisting and real email delivery still require an end-to-end test.
- [x] Service worker uses network-first navigation/app assets and a cached-shell fallback; offline/install/update behaviour still requires real-browser QA.
- [x] Secure adult owner onboarding and privileged-role provisioning requirements documented in OWNER_ONBOARDING.md.
- [x] Service worker now prefers fresh navigation and app assets online, with cached-shell fallback offline.
- [x] Authentication, receipt-history, owner-dashboard and owner-notification status messages expose polite, atomic screen-reader status regions.
- [x] Keyboard focus indicators cover links, buttons, text/email/password inputs, select controls, textareas and the authentication dialog.
- [x] Added a keyboard skip link to the main content and an accessible name for the primary navigation.
- [x] Status-region CI checks reject duplicate live-region and atomic attributes.
- [ ] Verify skip-link visibility and focus transfer with keyboard-only testing on desktop and mobile browsers.
- [ ] Verify the Content Security Policy against production browser console/network activity, including Supabase auth, database requests, password recovery, and receipt printing.
- [x] Added a restrictive meta Content Security Policy and strict-origin-when-cross-origin referrer policy for the static frontend; HTTP response-header policies still depend on the production host.
- [x] Receipt print window opener is cleared and displayed customer/supplier references are escaped before rendering.
- [ ] Manual keyboard-only and screen-reader walkthrough of sign-in, password recovery, receipt history and owner notifications.
- [ ] Manual mobile browser QA for focus visibility, dialog operation, live status announcements and clearing of authentication fields when the dialog is dismissed.
- [ ] Verify receipt and owner financial displays show safe unavailable labels for missing/invalid amounts, timestamps, references and malformed daily/monthly report periods.
- [ ] Repeat approved migration review and tests against the exact production schema before any live migration.
- [ ] Production deployment and payment activation remain blocked pending adult account-holder approval, provider approvals, signed webhook verification, payout-account encryption, and end-to-end sandbox tests.

## Launch rule
Do not merge, deploy, enable payments, accept customer funds or enable withdrawals based solely on development CI. Production requires every applicable gate in `PRODUCTION_READINESS.md`, including eligible-adult account-holder approval, production migration review/backup, approved provider integrations, signed webhook verification, payout-account encryption, real-browser QA and end-to-end sandbox tests.


## Customer account and support UX follow-up
- [x] Account overview displays email and verification status, with a Supabase Auth resend-verification action.
- [x] Authentication errors are mapped to customer-safe messages; unverified session-check failures hide account/receipt data.
- [x] Auth form mode controls, field descriptions and dynamic error announcements have accessible semantics.
- [x] CI runs a dedicated customer-authentication safety contract check.
- [x] Password confirmation errors have customer-friendly feedback; password inputs are cleared after submission.
- [x] Signed-in verification resend handles session lookup errors without an unhandled promise.
- [x] Catalogue search and category filters identify their result region; the empty-results state is announced to assistive technology.
- [x] Receipt history includes a manual refresh control and retains the trusted-receipts-only query.
- [x] Homepage links directly to the Help Centre and communicates that no verified support channel is accepting requests yet.
- [x] CI checks the customer account controls, receipt refresh behaviour, support page, and visible draft-only legal page notices.
- [ ] Test registration, confirmation-email resend, password recovery, sign-in/out and session expiry with an approved test inbox in the production browser origin.
- [ ] Complete keyboard/screen-reader and real-device QA for account verification and receipt refresh.
- [ ] Complete legal review and approve actual support contact details before publishing policies as effective or accepting customer requests.

- [x] Account verification resend reports status in the account area; session, receipt and owner-permission network exceptions fail safely without exposing private data. CI covers these exception paths.

- [x] CI static contract updated for account-area verification feedback; thrown profile, financial-report and owner-notification failures have safe handling and regression assertions.


## Service-worker privacy follow-up
- [x] Service worker cache allowlist contains only the public application shell and static assets.
- [x] Dynamic same-origin pages and API responses bypass Cache Storage to avoid retaining private customer or owner data.
- [x] Service-worker install/activation lifecycle waits for cache preparation and old-shell cleanup before claiming clients.
- [x] CI simulates private API bypass, public asset refresh, and offline homepage fallback.
- [ ] Verify PWA install, update, offline navigation and sign-out behaviour on supported mobile browsers.


## Static information-page security
- [x] Added a restrictive script-free CSP to the 404, Help Centre, privacy, terms and refund pages.
- [x] Added strict-origin referrer policy to all five static information pages.
- [x] Added CI regression checks for required CSP directives and referrer policy.
- [ ] Configure equivalent security response headers at the production hosting layer and verify with browser developer tools.

- [ ] Test receipt actions with a screen reader; verify WhatsApp share excludes customer/supplier references and printed receipt values render as text, not markup.

- [ ] Verify keyboard-only navigation and operating-system reduced-motion settings on mobile and desktop.


- [x] DOM contract checks verify all JavaScript ID lookups exist, HTML IDs are unique, and buttons declare explicit types.


## DOM and semantic accessibility regression coverage
- [x] CI checks declared document language and mobile viewport metadata.
- [x] CI checks the main landmark/skip-link target and named primary navigation.
- [x] CI checks the authentication dialog references an existing accessible title.
- [x] CI checks ARIA labelled-by, described-by and controls references resolve to existing IDs.
- [x] CI checks explicit form-label targets resolve to existing IDs.
- [ ] Manually verify labels, landmarks and dialog announcements with keyboard and screen-reader testing on supported browsers.


## Additional PWA isolation validation
- [x] CI checks every service-worker shell allowlist entry is unique, relative, traversal-free and resolves to a real public asset.
- [x] Service-worker simulation verifies private same-origin responses are passed through without cache writes and private API requests fail closed offline rather than falling back to the public app shell.
- [ ] Verify the same behaviours in supported mobile browsers, including offline account pages, sign-out and service-worker updates.


## GitHub Pages deployment workflow regression checks
- [x] Development CI extracts and executes the same Node validation block used by the Pages deployment workflow.
- [x] CI verifies automatic and manual Pages deployment are restricted to the main branch.
- [x] Deployment catalogue validation locates the service grid even when accessibility/DOM attributes are added to its opening tag.
- [ ] Run the Pages deployment workflow from main only after adult owner approval and completion of the production release checklist.


## Customer-facing trust and availability safeguards
- [x] CI verifies every proposed catalogue card remains visibly marked Coming soon or Not activated.
- [x] CI verifies wallet funding and withdrawals remain disabled until approved financial integrations exist.
- [x] CI verifies privacy, terms and refund documents remain draft-only and retain required legal/business completion placeholders.
- [x] CI verifies the Help Centre does not claim to accept tickets or publish unverified email/phone contacts.
- [ ] Adult business owner and qualified Nigerian counsel complete and approve customer-facing policies before collecting live customer data or accepting orders.
- [ ] Publish and monitor verified customer-support channels before inviting customer support requests.


## Privileged staff MFA enforcement
- [x] Staff role-based RLS helper requires the signed-in JWT assurance claim `aal2`.
- [x] Owner dashboard checks Supabase Auth MFA assurance before requesting any financial reports or staff notifications.
- [x] CI tests that an owner with AAL1 cannot access financial account definitions; role visibility tests use AAL2 identities.
- [ ] Eligible adult owner and each privileged staff member enrol and verify an authenticator factor in production, then test sign-in at AAL2.
- [ ] Confirm production Auth MFA policy, factor recovery and staff offboarding procedures before enabling owner access.


## Owner dashboard privacy regression checks
- [x] Monthly financial activity is contained inside the owner/finance-only area.
- [x] Dashboard refresh clears prior daily/monthly financial rows and staff notifications before checking the current identity and role.
- [x] CI verifies financial/notification queries happen only after AAL2 verification.
- [ ] Manually test owner-to-support role changes and account switching in a browser with separate test identities.


## Staff MFA user experience
- [x] Owner workspace includes TOTP enrollment using a QR code or manual setup key.
- [x] Owner workspace challenges an existing verified authenticator after password sign-in.
- [x] Verification uses Supabase Auth challenge/verify APIs; private data stays hidden until AAL2.
- [x] Verified-factor management lists authenticators and permits removal only when another verified factor remains, with explicit confirmation and session refresh.
- [x] Browser UI never removes unverified abandoned setup factors; these remain blocked until trusted adult-admin cleanup.
- [ ] Adult account holder tests enrollment, challenge, invalid codes, lost-device recovery and factor removal in production.

- [ ] Adult project administrator documents and tests a trusted recovery/removal procedure for abandoned unverified factors, lost devices and staff offboarding.

- [ ] Adult account holder tests factor replacement, removal, lost-device recovery and staff offboarding in production.


## Verified repository checkpoint — 2026-12-23 (PR #40)

- [x] PR #40 merged to `main` at `4080567b4ce8ff313369b87c5b6c8a2ae6ecff5c`.
- [x] Development CI run [#51371465116](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51371465116) passed both `validate` and `database-tests`.
- [x] Customer-facing supplier validity labels now trim whitespace and show the unavailable label for blank/non-string values; no missing validity is fabricated.
- [x] PR #40's frontend merge was published by Pages run [#51372074946](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51372074946).
- [ ] Production Supabase migration history and schema remain unverified. The repository has 20 migrations and 11 SQL test files; CI replay is isolated and does not modify production.
- [ ] All external release gates remain open: adult-owned provider/account approvals, production DB backup/migration review, owner MFA, payout encryption, trusted transaction authentication, payment/supplier/refund integrations, email/security headers, legal review and end-to-end QA.

**Keep checkout, customer funds, supplier purchases, refunds, receipts and withdrawals disabled until the relevant independent gates pass.**


## Verified repository checkpoint — 2026-12-23 (PR #41)

- [x] PR #41 merged to `main`; its development CI run [#51372276242](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51372276242) passed both `validate` and `database-tests`.
- [x] Pages deployment run [#51372697836](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51372697836) succeeded on retry (attempt 2). Attempt 1 encountered a temporary artifact-lookup failure after upload.
- [x] The current public website deployment contains the read-only supplier catalogue display fix from PR #40; no live purchases or financial operations were enabled.
- [ ] Production Supabase migration history, schema and backup/recovery state remain unverified. The repository contains 20 migrations and 11 SQL test files; isolated CI replay does not modify production.
- [ ] External release gates remain outstanding: adult-owned provider approvals, production database review, owner MFA, payout encryption, trusted transaction authentication, payment/supplier/refund integrations, email/security headers, legal review and end-to-end QA.

**Keep checkout, customer funds, supplier purchases, refunds, receipts and withdrawals disabled until all relevant independent gates pass.**


## Latest repository CI checkpoint — 2026-12-23 (PR #45)
- [x] README and deployment checklist status corrected to reflect the current main branch.
- [x] Validation job passed in workflow run [#51378004420](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51378004420).
- [x] Isolated Supabase migration replay, pgTAP suite and fail-closed Edge Function smoke tests passed in the same run.
- [ ] Production Supabase migration history, backup/recovery, Edge Function deployment and secrets remain unverified; no production changes were made.
- [ ] Payment and supplier purchase integrations, payout encryption, adult-owned provider approval, legal review and manual browser/device QA remain release blockers.


## Latest verified release checkpoint — 2026-12-24 (PR #47)
- [x] Full validation and database-test workflow now runs on pushes to `main` and pull requests.
- [x] PR #47 CI run [#51380330007](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51380330007) passed frontend/security validation, isolated Supabase startup, fail-closed Edge Function smoke tests, all 21 migration replays and 152 pgTAP tests across 12 SQL files.
- [x] GitHub Pages deployment run [#51540469467](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51540469467) succeeded for the merged `main` commit.
- [ ] Production Supabase migration history, backups/recovery, Edge Function deployment and secrets remain unverified; no production changes were made.
- [ ] Payment and supplier purchase integrations, payout encryption, eligible adult account-holder/provider approvals, legal review and manual browser/device QA remain release blockers.
