# WhipSub deployment checklist

## Current package status
- [x] Responsive frontend foundation
- [x] Dashboard style compatibility layer
- [x] Proposed extended service catalogue (all items disabled pending verification)
- [x] PWA manifest and service worker
- [x] Supabase auth client integration (requires project config)
- [x] Core database schema and RLS
- [x] Safe server-side endpoints that fail closed
- [x] Existing Supabase project connected; original core migration applied once (do not rerun)
- [ ] New customer receipt migration reviewed and applied once
- [ ] Trusted receipt-creation migration (008) reviewed and applied once, after order guards and provider-event prerequisites
- [ ] Owner access/notification migration reviewed and applied once
- [ ] Double-entry financial ledger migration reviewed and applied once
- [ ] Apply new migrations in order: 001 receipts, 002 owner access, 003 ledger, 004 order guards, 005 provider events, 006 finance operations, 007 reconciliation, 008 trusted receipt creation
- [ ] Order verification guard migration reviewed and applied once
- [ ] Provider event processing migration reviewed and applied once
- [ ] Refund/expense workflow migration reviewed and applied once
- [ ] Provider-event/ledger reconciliation view migration reviewed and applied once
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
- [ ] GitHub Pages deployment re-run after adding Actions artifact read permission
- [ ] Approved payment provider integrated and sandbox-tested
- [ ] VTU aggregator integrated for airtime/data
- [ ] TV/electricity providers integrated and tested
- [ ] Airtime-to-cash and bank payout provider approved and integrated
- [ ] OTP/SMS provider configured if phone OTP is required
- [ ] Admin role assignment and audit workflow tested (no client-side role escalation)
- [ ] Fraud controls, limits, reconciliation and support processes tested
- [ ] Legal/compliance and provider terms reviewed by eligible adult account holder
- [ ] Production launch approval


## Validation completed on 2026-12-09
- [x] Fresh local Supabase database replayed the core migration and all eight new migrations in timestamp order.
- [x] pgTAP suite passed: 39 financial/permission assertions and 8 runtime role-isolation assertions (47 total).
- [x] Owner, finance, support and ordinary-customer notification visibility tested using disposable local identities.
- [x] Owner/finance access to financial-account definitions and support/customer denial tested under authenticated RLS.
- [x] Frontend syntax, protected dashboard wiring and migration-presence checks passed in GitHub Actions.
- [x] GitHub Pages deployment job is restricted to `refs/heads/main`, including manual dispatch; development branches cannot be published through that workflow.
- [x] Browser configuration uses a public Supabase publishable key only; privileged service-role/provider secrets are not placed in frontend files.
- [x] Password-reset request and password-update UI added; Supabase redirect allowlisting and real email delivery still require configuration and end-to-end testing.
- [ ] New customer receipt RLS test (two separate customers plus client-write denial) must pass in CI before marking receipt isolation complete.
- [x] Mobile breakpoints and narrow-screen layout rules are covered by source-level CI checks; actual device/browser visual QA remains outstanding.
- [x] Password recovery controls and Supabase recovery events are implemented; production redirect allowlisting and real email delivery still require an end-to-end test.
- [x] Service worker uses network-first navigation/app assets and a cached-shell fallback; offline/install/update behaviour still requires real-browser QA.
- [x] Secure adult owner onboarding and privileged-role provisioning requirements documented in OWNER_ONBOARDING.md.
- [x] Service worker now prefers fresh navigation and app assets online, with cached-shell fallback offline.
- [x] Authentication, receipt-history, owner-dashboard and owner-notification status messages expose polite, atomic screen-reader status regions.
- [x] Keyboard focus indicators cover links, buttons, text/email/password inputs, select controls, textareas and the authentication dialog.
- [x] Added a keyboard skip link to the main content and an accessible name for the primary navigation.
- [x] Status-region CI checks reject duplicate live-region and atomic attributes.
- [ ] Verify skip-link visibility and focus transfer with keyboard-only testing on desktop and mobile browsers.
- [ ] Manual keyboard-only and screen-reader walkthrough of sign-in, password recovery, receipt history and owner notifications.
- [ ] Manual mobile browser QA for focus visibility, dialog operation and live status announcements.
- [ ] Repeat approved migration review and tests against the exact production schema before any live migration.
- [ ] Production deployment and payment activation remain blocked pending adult account-holder approval, provider approvals, signed webhook verification, payout-account encryption, and end-to-end sandbox tests.

## Launch rule
Do not enable payments or accept customer funds until all relevant provider integrations are complete and end-to-end tested.
