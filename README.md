# WhipSub — deployable website and backend foundation

## Current verified status — 2026-12-27

- **Latest verified main commit:** `b8f17dc6323ca8e229946221dc0732a628178aca`.
- **GitHub Pages deployment #99:** completed successfully for this commit. **Development checks #390:** completed successfully; both `validate` and `database-tests` passed. The release-boundary check that previously failed on a stale asset-version assertion now passes. Database tests ran in an isolated local Supabase stack; they do not certify production schema state.
- The website includes the read-only VTUAgent catalogue panel, customer email authentication/profile controls, referral-code display, customer support ticket submission for verified signed-in users, and an MFA/AAL2-gated staff support queue. The staff queue is read-only; staff replies are not implemented. Production currently has zero provisioned staff accounts and zero support tickets.
- The catalogue function is authenticated and read-only. The website reports how many plans include validity and how many omit it. Missing supplier validity is not guessed; the actual VTUAgent account response still needs safe diagnostic confirmation.
- A subset of database changes has been applied and verified in the production Supabase project, including customer receipts, owner notifications, financial ledger structures, referral-code support, support-ticket controls and security hardening. Do not infer that every repository migration is applied or that CLI migration history is reconciled: production migration tracking was not available during the last check.
- Payment collection, checkout, wallet funding, supplier purchases/fulfilment, refunds, airtime-to-cash and withdrawals remain disabled. The order-creation, payment-webhook and admin-order Edge Functions remain fail-closed placeholders. Payout-account data access remains blocked pending encryption and key lifecycle.
- Production readiness still requires adult account-holder/provider approvals, owner provisioning and MFA, Paystack sandbox/webhook verification, supplier purchase and fulfilment integration, PIN/passkey verification, receipt-generation service, payout encryption, legal approval and hands-on browser/device QA. Do not accept customer funds or enable money movement.

This dated status supersedes older deployment, test-count and feature-status statements below where they conflict. Historical notes remain for audit context; they are not evidence of current production approval.

## Read this first
This is real source code, not a screenshot or a fake checkout. The responsive customer website is deployable as a static website. Supabase authentication/database code is included but requires your own Supabase project configuration. Live vending, payment collection, OTP delivery, airtime-to-cash and bank payouts are **not activated**. Supplier catalogue access is read-only; payment and purchase integrations are not implemented. Checkout intentionally remains unavailable. Do not collect customer funds until the relevant integrations are implemented and end-to-end tested.

## Website deployment
The website is in `public/`. A GitHub Actions workflow in `.github/workflows/deploy.yml` deploys that folder to GitHub Pages whenever code is pushed to `main`.

1. Commit the project files to the repository's `main` branch.
2. Open repository **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Open the **Actions** tab and wait for `Deploy WhipSub website to GitHub Pages` to finish with a green check.
5. Open the published URL shown in the workflow deployment summary.

No `npm install` or `npm run build` is required for this static HTML/CSS/JavaScript frontend. Running npm in the repository root will fail because this package intentionally has no `package.json`.

## Supabase setup
1. Create a Supabase project through an eligible account holder; an adult/guardian must handle age-restricted accounts and agreements.
2. **Existing WhipSub project:** the core migration `supabase/migrations/202612050001_whipsub_core.sql` has already been applied once. Do not run it again. For a fresh, separate Supabase project only, review and apply the core migration once.
3. Copy `public/config.example.js` to `public/config.js`, then fill in the Supabase project URL and anon/public key.
4. Commit the configured `public/config.js` only if you understand it contains the public anon key (never service-role keys). Better use GitHub Actions secrets and a build step for production if you want to avoid committing configuration.
5. In Supabase Authentication, enable email/password and set the published GitHub Pages URL as an allowed redirect URL.
6. Test account registration and sign-in.

## Before live vending
VTUAgent is the selected supplier path, but its current repository integration is authenticated and read-only; it does not place orders. An approved payment provider must complete account review and sandbox integration before any payment collection. Add supplier/payment calls only in server-side Edge Functions. Validate webhook signatures, use idempotency keys, verify payments before fulfilment, reconcile supplier status, implement refunds and fraud controls, and test in sandbox. TV/electricity require supported provider products. Airtime-to-cash and bank payouts require separate provider approval and risk checks. Phone OTP requires an SMS provider. Never put service-role keys or provider secrets in browser code.

## Current feature status
- Website layout, responsive navigation and additive dashboard style compatibility layer: deployed on GitHub Pages.
- Expanded proposed catalogue: broadband, gift cards, domains, hosting, business email, online learning, authorised exam services, cloud storage, graphic design and international airtime; all remain unavailable until suppliers, permissions and delivery are verified.
- PWA manifest and service worker: included. The service worker now prefers fresh navigation and app assets when online and falls back to the cached shell offline; PWA behaviour depends on HTTPS hosting and browser support.
- Supabase auth client: email/password registration and sign-in are implemented; password-reset requests and secure recovery-link password updates are now included. Authentication errors now use customer-safe messages, and account/receipt details are cleared when session status cannot be verified; a source-level regression check runs in CI. This automated check validates source contracts only; it does not replace live inbox, browser, or screen-reader testing. The authentication regression check also covers safe password-confirmation feedback, clearing password fields after submission, resilient verification resend handling, and catalogue search result announcements. Configure the published URL in Supabase Auth's redirect allowlist and test real email delivery before launch.
- Database schema/RLS: the original core migration has already been applied once to the existing WhipSub Supabase project. All 21 SQL migrations have replayed successfully from scratch in disposable local CI; 12 SQL test files are present. Use the latest workflow run for the current assertion count. They have NOT been applied to the production project; an eligible adult must review the exact production target, backup and migration history before any production migration. Never rerun the core migration.
- Customer wallet balance/ledger: original schema only; no funding/withdrawal logic activated. A separate append-only double-entry business ledger is now prepared in a new migration.
- Customer receipt history UI: prepared to read protected receipt records, print/save through the browser's PDF dialog, and share a receipt summary through WhatsApp. Receipt schema/RLS pass isolated local CI; production migration and a trusted live payment-plus-delivery confirmation integration remain pending.
- Airtime/data/TV/electricity: catalogue schema and UI descriptions only; supplier integration not activated.
- Airtime-to-cash and bank payout: schema only; provider integration not activated.
- Referral programme: schema only; eligibility/crediting logic not activated.
- Owner dashboard: a role-gated private dashboard shell reads protected financial summary, daily/monthly activity and notifications. Owner/finance roles can see financial reports; admin/support roles see only permitted notifications. Staff role-based RLS access and the browser dashboard now require verified Supabase MFA assurance level AAL2; AAL1-only sessions cannot read privileged records. Production MFA enrollment, secure adult role provisioning, real provider events and browser QA remain pending.
- Receipt database migration: `supabase/migrations/202612090001_customer_receipts.sql` has passed isolated local CI replay but has not been applied to production. It allows customers to read only their own receipts; client-side inserts are denied. A trusted server function must create a receipt only after a successful order and confirmed supplier delivery.
- Owner access/notification migration: `supabase/migrations/202612090002_owner_access_notifications.sql` adds a security-definer role-check helper, role-limited read policies, and private role-targeted notifications. It has passed isolated local CI replay; production application remains pending. No client can assign admin roles or create notifications. The first owner role must be provisioned by an eligible adult through a trusted, audited Supabase administrative process; never expose service-role credentials in the browser.
- The existing `payout_accounts.account_number_encrypted` field is not encrypted despite its name, so it is deliberately excluded from privileged dashboard reads. A proper encrypted payout-account design is still required.
- Financial ledger migration: `supabase/migrations/202612090003_financial_ledger.sql` adds immutable double-entry journal entries, balanced debit/credit validation, idempotent server-only posting, role-limited read access, and lifetime, daily and monthly reporting views, including net profit after refunds and all recorded expenses. It has passed isolated local CI migration replay and the pgTAP suite; it has NOT been applied to production. Net profit subtracts refunds, supplier costs, payment fees and operating expenses; the available-bank-cash figure is an accounting estimate based only on posted entries, not a live bank balance and cannot authorise withdrawals by itself.
- Order verification guard migration: `supabase/migrations/202612090004_order_verification_guards.sql` adds separate payment-verification and supplier-delivery evidence fields, unique provider-reference protections, immutable evidence after first verification, a database trigger that blocks a new successful order unless both sides are confirmed, and audit-log entries for security-relevant order changes. It also tightens receipt creation. It has passed isolated local CI migration and pgTAP tests; production application still requires eligible-adult review, backup and approval.
- Provider event processing migration: `supabase/migrations/202612090005_provider_event_processing.sql` adds a server-only idempotency registry with payload-digest mismatch detection, expiring processing leases, fresh claim tokens to prevent stale workers completing a reclaimed event, and restricted event visibility. It stores a digest and outcome code rather than raw webhook payloads. It has passed isolated local CI migration replay and covered pgTAP assertions; production application and true concurrent-worker/provider sandbox testing remain pending. It does not enable any provider.
- Refund/expense workflow migration: `supabase/migrations/202612090006_finance_operations.sql` adds auditable refund and expense requests, amount/order checks, separation between requester and reviewer, owner-only settlement confirmation, and server-only mutations. Settlement can be recorded only when linked to a processed provider-event receipt with the explicit `settlement_succeeded` outcome; callers cannot supply arbitrary settlement references. It does not itself move money or post ledger entries. It has passed isolated local CI migration and pgTAP tests; production application and real-provider workflow tests remain pending.
- Financial event reconciliation migration: `supabase/migrations/202612090007_financial_event_reconciliation.sql` adds an owner/finance read-only view matching provider-event records to financial journal entries and flagging unmatched events or journals. This is internal reconciliation only, not a bank statement or proof of withdrawable cash. It has passed isolated local CI migration and pgTAP tests; it has not been applied to production.
- Trusted receipt creation migration: `supabase/migrations/202612090008_trusted_receipt_creation.sql` adds a service-role-only, idempotent function that accepts only an order ID and derives every receipt field from the order. It refuses to create a receipt unless payment verification and supplier delivery evidence are both present. It passed isolated local CI migration replay and pgTAP tests; production application remains pending.
- Database regression tests: the repository contains 12 SQL test files, and the GitHub Actions `database-tests` job starts a disposable local Supabase stack, replays all 21 migrations from scratch, runs the 152-test pgTAP suite and smoke-tests the fail-closed Edge Functions. PR #47 workflow run [#51380330007](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51380330007) passed both `validate` and `database-tests`. This verifies the current repository in an isolated CI environment, not the connected production Supabase project.
- The order-verification migration's audit-trigger SQL delimiter was corrected after manual source review; the earlier static checks had not detected that syntax issue. All 21 SQL migrations have now been replayed successfully from scratch in the isolated local Supabase CI environment. Production review and an authorised deployment remain separate steps.
- Owner dashboard UI: the private workspace is hidden unless the signed-in user has an authorised role in `admin_users`. The browser only reads protected Supabase views and role-scoped notifications; it cannot post ledger entries or assign roles. Financial values remain unavailable until migrations are reviewed/applied and verified entries are posted.
- Ledger account categories separate service revenue, refunds/reversals, supplier costs, payment fees, operating expenses, provider clearing, unrestricted settled bank cash, restricted reserves, supplier prepaid balances, customer wallet liabilities, supplier payables and payout obligations. A transfer into the separate restricted-reserve account reduces unrestricted bank cash; the available-cash estimate subtracts outstanding obligations but does not deduct that reserve a second time. Owner drawings are classified as equity movements, not business expenses.
- OTP via SMS: not included; email verification can be configured through Supabase.

**Release boundary:** a green development CI run validates only repository source and disposable local database tests. It does not authorise production migrations, publish the site, activate checkout, accept funds, or enable withdrawals. See `PRODUCTION_READINESS.md` for the exact remaining external gates.

Historical deployment note: the Pages workflow was updated to grant `actions: read` so the deploy action can query the uploaded `github-pages` artifact. The fix was verified by the successful Pages deployment recorded in the latest website release checkpoint below; no additional deployment is required for README-only changes.

A GitHub Actions workflow checks JavaScript syntax, migration safeguards, finance-operation controls, reconciliation view, protected dashboard data connections, owner-summary columns, pgTAP assertion-count consistency and the 16-card catalogue. A separate CI job starts a disposable local Supabase stack, applies all migrations from scratch and runs pgTAP; this does not touch the connected production Supabase project and does not deploy the branch to the live site. Do not treat the static validation job alone as proof that migrations execute successfully. Review the current 20-migration set and production migration history before any authorised production application; do not assume local CI has changed production. Do not rerun the core migration. See `DEPLOYMENT_CHECKLIST.md` before launch.


## Guest browsing experience
- Guest browsing has a tab-local 30-minute inactivity timer and now optionally requests a stateless, HMAC-signed server guest token. The token is stored only in `sessionStorage`, refreshed while the tab is active, and grants no access to private data or actions. If the Edge Function is not deployed or its adult-managed signing secret and exact origin allowlist are not configured, the browser explicitly falls back to local-only guest browsing.
- The server guest-session Edge Function is repository code only; it has not been deployed to the production Supabase project. It stores no guest token or IP address in the database and does not use the existing locked `guest_sessions` table. Its token is only a public-browsing session marker and must never be accepted as authentication for customer data, supplier plans, orders, wallets, support, purchases or other private actions.

## Customer account and support experience
- The customer dashboard groups account identity, email verification, profile editing, password-reset email requests, referral-code sharing and privacy controls into a responsive account workspace. Profile changes are scoped to the signed-in customer's own profile.
- Account deletion is a review request only; it does not immediately delete the authentication identity or customer records. The request remains subject to the existing account-deletion RLS policy and authorised review.
- Customer account overview displays the signed-in state, email address, email-verification status, and profile name where available. Customers can request a verification email through Supabase Auth without exposing privileged credentials.
- Receipt history includes a manual refresh control and continues to show only trusted receipts created after verified payment and supplier delivery. Pending and failed orders are never presented as completed receipts.
- The customer support form accepts tickets only from signed-in, email-verified customers. Customers can view their own recent tickets. The private staff queue requires authorised MFA/AAL2 access and is read-only; no staff account is currently provisioned, and staff replies are not implemented. No unverified public support email or phone number is advertised.
- Privacy, terms and refund pages are draft templates only. They are not effective policies and must be completed and approved by the adult business owner and qualified Nigerian counsel before customer data collection or live services.

### Resilience follow-up
Account verification feedback is shown in the account area when requested there. Thrown session, receipt-history and owner-permission request failures are handled safely; private account and owner data remain hidden when access cannot be verified. These source-level checks still require real-browser network interruption testing.

The follow-up also handles thrown profile, owner-financial-summary and owner-notification requests. Financial figures remain hidden when report queries cannot be completed. CI's static contract accepts the verification-resend feedback-target parameter and checks these exception paths.


### Service-worker privacy hardening
The service worker caches only the public application shell and its allowlisted static assets. Dynamic same-origin pages and API responses bypass Cache Storage so private account data cannot be retained by the offline cache. CI runs a Node-based service-worker contract test for private-response cache bypass, shell asset refresh, and offline homepage fallback. This remains a source-level simulation; real-device install/update/offline QA is still required.


### Static-page security policy
The 404, Help Centre, privacy, terms and refund pages now apply a restrictive meta Content Security Policy that disallows scripts and network connections, plus a strict-origin referrer policy. CI checks these policies for every static information page. The main application has a separate policy allowing only its required Supabase and CDN connections. Hosting-level HTTP response headers remain a production configuration task.


### Authentication event handling
Supabase auth-state events schedule the account/session refresh after the auth callback returns. This avoids re-entering Supabase Auth while its internal event/lock handling is active. CI checks this source-level contract; a real-browser sign-in, sign-out and recovery-link walkthrough is still required.


### Authentication dialog privacy
Closing the customer authentication dialog clears password, password-confirmation and registration-name fields. CI checks that dismissal cleanup remains in place.


### Owner report date handling
Daily and monthly report periods are validated before display. Missing or malformed period values show clear unavailable labels instead of browser-specific invalid-date text; CI checks both report paths.


### Receipt sharing and accessibility
Receipt print and WhatsApp actions expose receipt-specific accessible labels. WhatsApp shares include only the receipt summary, not customer or supplier references; printed receipt fields are HTML-escaped.


### Accessibility and motion preferences
The public stylesheet keeps visible keyboard focus indicators and honours the operating system's reduced-motion preference by disabling smooth scrolling and minimising transitions, animations and hover movement. CI checks these accessibility contracts.


### DOM wiring and form safety
Every JavaScript ID lookup is checked against the page markup, duplicate HTML IDs are rejected, and every button declares an explicit type so controls cannot accidentally submit a surrounding form. These contracts run in CI.


## Accessibility and DOM regression checks
The development-branch CI verifies unique element IDs, JavaScript-to-DOM lookups, explicit button types, document language and mobile viewport metadata, main and primary-navigation landmarks, the authentication dialog's accessible title, and the integrity of ARIA and explicit label references. These source-level checks complement, but do not replace, keyboard, screen-reader and real-device testing.


## Browser configuration security checks
Development CI verifies that the browser configuration uses HTTPS and a Supabase publishable key only, rejects privileged-key/token patterns, and checks the main-page Content Security Policy for same-origin defaults, blocked objects, restricted forms/base URLs, no wildcard or unsafe-eval scripts, and explicit Supabase API/realtime origins. The Supabase client remains loaded from the explicitly allowlisted jsDelivr package path; production browser QA and response-header configuration are still required.


## Edge Function release guard
CI checks that order creation requires POST and a valid authenticated session, and that order creation, payment webhooks and admin order mutation remain explicit HTTP 503 fail-closed placeholders. The checks also reject provider/network calls and database mutation methods in these unconfigured endpoint scaffolds. Replace these guards only alongside approved providers, server-side signature verification, role authorization, audit logging and sandbox/end-to-end tests.


CI also verifies that local links, assets and in-page anchors used by the static HTML pages resolve to files and targets inside the public website directory.


- PWA release checks validate the relative install scope, standalone display mode, same-origin icon assets, icon metadata and main-page manifest wiring. Service-worker tests also verify that POST requests and cross-origin requests bypass the app cache, stale WhipSub caches are removed, and unrelated caches are preserved.


### PWA shell asset integrity
The PWA contract also parses the service worker's explicit public-shell allowlist and verifies every listed path resolves to a unique file inside the public directory. The service-worker simulation confirms private same-origin requests use their network response and fail closed while offline rather than receiving a cached application shell. This does not replace real-browser offline and update testing.


### GitHub Pages release workflow validation
Development CI executes the exact embedded Node validation block from the GitHub Pages deployment workflow. This catches workflow-script syntax errors and stale HTML selectors before a release attempt, and verifies that automatic and manual deployment remain restricted to the main branch. It does not deploy the development branch.


### Customer-facing trust and availability regression checks
A dedicated CI contract checks that all 16 catalogue cards remain visibly unavailable, the wallet and withdrawals remain disabled, policy pages remain marked as unapproved drafts with completion placeholders, and the Help Centre does not imply that tickets or unverified contact channels are active. These are source-level release safeguards, not a substitute for legal approval or customer support operations.


### Privileged staff MFA enforcement
Migration `202612090009_staff_mfa_enforcement.sql` strengthens the shared role-check helper so every policy using staff roles requires the signed-in JWT to carry `aal2`; the owner dashboard independently verifies the Supabase Auth assurance level before requesting any financial report or staff notification. Local pgTAP tests verify an owner with AAL1 cannot access financial accounts and existing role isolation still works with AAL2. An eligible adult must still enrol and verify authenticator MFA for the real production owner/staff accounts.


### Owner dashboard stale-data isolation
Monthly financial activity is contained inside the owner/finance-only financial area. Every owner dashboard refresh clears prior daily/monthly figures and staff notifications before checking the next session and role, preventing old private content from remaining visible after an account switch or staff-role change. CI checks this DOM boundary and reset ordering; browser QA remains required.


### Staff MFA enrollment and sign-in challenge
The private staff workspace now provides an adult-account-holder TOTP setup flow (QR code or manual setup key), verification, and a sign-in challenge for an already enrolled authenticator. Unverified abandoned setup factors can be restarted; verified factors are not silently removed. The QR code and setup key are cleared when the dashboard context changes. AAL2 remains enforced by RLS. The adult account holder must still test enrollment, challenge, factor recovery and account offboarding in the real production Auth configuration.

The verified-factor management panel lists staff authenticators and permits removal only when at least one other verified factor remains, with explicit confirmation and session refresh. Abandoned unverified setup and lost-device recovery still require a trusted adult-admin process. See the official [Supabase MFA guide](https://supabase.com/docs/guides/auth/auth-mfa).

The MFA management panel requires AAL2 and prevents removal of the last verified factor. Lost-device and abandoned unverified-factor recovery still require a trusted adult-admin process. See the official [Supabase MFA guide](https://supabase.com/docs/guides/auth/auth-mfa).


### Customer transaction confirmation (required before checkout)
Checkout does not exist yet. The first implementation must require a server-verified transaction PIN or WebAuthn passkey/device biometric user-verification before order submission, bind approval to the exact order details and prevent replay. Biometrics stay on-device; WhipSub must never collect biometric templates. Receipts remain available only after verified payment and confirmed supplier delivery. See CUSTOMER_TRANSACTION_CONFIRMATION.md. This is a required design gate, not a live feature; order and webhook endpoints remain HTTP 503 placeholders.


## Historical repository checkpoint — 2026-12-23 (PR #40)

- PR #40, **Trim whitespace-only supplier validity in the catalogue**, is merged to `main` at `4080567b4ce8ff313369b87c5b6c8a2ae6ecff5c`.
- Development CI run [#51371465116](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51371465116) passed both `validate` and `database-tests`. The frontend now trims supplier validity text before display and retains the explicit unavailable label for blank/non-string values.
- GitHub Pages run [#51372697836](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51372697836) completed successfully on retry (attempt 2) for the PR #41 merge commit.
- Repository state at this checkpoint contains 20 SQL migrations and 11 SQL test files. CI replays/tests them only in an isolated local Supabase stack; production migration history remains unverified.
- The catalogue remains authenticated and read-only. Missing supplier validity is not inferred, and no payment, purchase, fulfilment, refund or payout path is enabled.

**Release decision remains unchanged: no live checkout, no customer funds, no supplier purchases, no refunds and no withdrawals.**


## Historical repository checkpoint — 2026-12-23 (PR #41)

- **Latest inspected `main` commit before this documentation update:** `dc5607271b9f654c30df3decbc3043b780e02826`, merging PR #41.
- PR #41 records PR #40's catalogue validity display fix and updates the release-boundary documentation. Its development CI run [#51372276242](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51372276242) completed successfully: both `validate` and `database-tests` passed.
- GitHub Pages run [#51372697836](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51372697836) succeeded on retry (attempt 2). Attempt 1 failed because the deploy action temporarily could not find the uploaded artifact; the retry completed successfully.
- The repository contains 20 SQL migrations and 11 SQL test files. CI migration replay/pgTAP tests run in an isolated local Supabase stack; this is not proof of production Supabase migration state.
- The read-only VTUAgent catalogue remains the only supplier integration. Missing validity values are not guessed. Payment, checkout, supplier purchase, fulfilment, refund and withdrawal operations remain disabled.

**Release decision: no live checkout, no customer funds, no supplier purchases, no refunds and no withdrawals until all external production, provider, security, legal, reconciliation and adult account-holder gates are independently completed.**


## Latest verified website deployment checkpoint — 2026-12-23 (PR #43)

- PR #43 merged the supplier-selection and production-readiness documentation corrections plus automated documentation contract checks.
- Latest verified `main` commit: `95c5ff3bb36a2d48ece1ba3219c49ee640638a6b`.
- PR #43 CI run [#51375929207](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51375929207) passed both `validate` and `database-tests`.
- GitHub Pages deployment run [#51376292144](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51376292144) completed successfully after retrying the deploy job.
- This release did not enable financial services or deploy Supabase migrations/Edge Functions.


## Latest documentation checkpoint — 2026-12-23 (PR #45)

- PR #45 refreshed this README's current-status summary and removed stale supplier-selection and database-test descriptions.
- PR #45 merged to `main` at `67cc050068655a5a860d056e623fb054cbcde5e3`.
- Both `validate` and `database-tests` passed in workflow run [#51378004420](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51378004420).
- This was a documentation-only change; it did not modify the published website or production Supabase resources.


## Latest verified release checkpoint — 2026-12-24 (PR #47)

- PR #47 merged to `main` at `bf05f246be88c98e8c74df1b197c8e6036f607bf`; it enables the existing full validation and isolated Supabase database-test workflow on pushes to `main` as well as pull requests.
- PR #47 workflow run [#51380330007](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51380330007) passed both jobs. The database job replayed all 21 migrations, ran all 12 SQL test files (152 pgTAP tests), and passed fail-closed Edge Function smoke tests.
- GitHub Pages deployment run [#51540469467](https://github.com/sharpwhip-ltd/WhipSub/actions/runs/51540469467) completed successfully for the merged `main` commit.
- PR #44 added database guards and regression tests for customer support-ticket input; the support page itself still does not accept tickets or claim an active contact channel.
- These checks verify repository code in isolated CI and the static Pages deployment only. They do not apply production migrations, deploy/attest Supabase Edge Functions, or activate payments, supplier purchases, customer funds, refunds or payouts.

## Service catalogue — Run 2
- The authenticated VTUAgent data-plan view supports search by network, plan name and plan ID, plus network filters and visible result counts.
- The UI displays supplier-provided validity and explicit diagnostic counts/types. Missing validity is not inferred or fabricated.
- Airtime, TV and electricity provider coverage is labelled as documented API capability only; account-tier availability and service activation remain unverified.
- Airtime-to-cash remains unavailable until a supplier, legal/policy review and secure payout process are approved. No bank or phone details are collected by this preview.
- All supplier catalogue functions remain read-only. No purchase endpoint, wallet debit or customer charge is invoked.


## Run 13 — password-recovery regression coverage and stateless guest-session foundation (2026-12-27)

- Confirmed the existing customer password-recovery flow uses Supabase Auth's email recovery, opens a dedicated new-password form on the `PASSWORD_RECOVERY` event, checks password confirmation and updates the password through Auth. Expanded the regression contract to protect those behaviours.
- Added a stateless `guest-session` Edge Function. It issues 30-minute HMAC-SHA-256 signed tokens, validates them, and refreshes them on active browsing. It uses Web Crypto only, keeps tokens out of the database, and does not store IP addresses or other guest identity data.
- The guest endpoint requires a signing secret of at least 32 characters and an exact comma-separated origin allowlist. It returns a fail-closed 503 until both are configured. Its only purpose is to mark a public browsing session; it is not an authentication or authorisation credential.
- The browser stores the token in tab-scoped `sessionStorage`, refreshes it at most every 10 minutes while active, and clearly labels local-only fallback if the server function is missing or unavailable.
- Added contract tests and local Edge Runtime smoke checks. The local CI test deliberately expects the function to return `GUEST_SESSION_NOT_CONFIGURED` when no signing secret/origin configuration is supplied.
- No database migration, production Supabase deployment, secret configuration, payment integration, supplier purchase, customer-data access, or money movement is included. The production `guest_sessions` table remains locked and unused.

**Run 13 boundary:** the code and regression coverage are prepared, but server-issued guest sessions remain inactive in production until the adult project operator configures the secret/origin allowlist and separately deploys the Edge Function. Local-only guest browsing remains available. All financial operations remain disabled.


## Run 14 — private customer activity timeline (2026-12-28)

- Added a customer-facing account activity timeline combining the signed-in customer's verified delivery receipts and, after email verification, their own support-request summaries.
- Activity is ordered newest first, rendered with safe text nodes, and cleared when there is no verified session. The feed does not expose owner notifications, staff records, provider payloads or other customers' data.
- The timeline reuses existing protected receipt and support-ticket records. No database migration, production schema change, notification write path, payment operation or supplier purchase was introduced.
- Support-request activity is a submission/status summary; staff replies and real-time push notifications are not implemented.
- Added a CI contract for the activity UI, scoped read queries, session reset, ordering and safe rendering.

**Run 14 boundary:** this is a read-only customer activity view. It does not create notifications or claim real-time delivery; it reflects records available when the page loads or the user refreshes. All financial operations remain disabled.


## Run 15 — unified live data-plan catalogue (2026-12-28)

- The authenticated VTUAgent response supplies the data-plan catalogue, including the requested distinct MTN and Airtel options where the supplier actually returns them.
- MTN, Airtel and other networks are presented together in the same catalogue structure and consistent plan-card design. There is no separate featured MTN/Airtel panel or duplicated set of plan cards.
- Network filters and search apply to the same complete supplier catalogue. Supplier plan names and prices are shown as returned; validity is displayed only when supplied and is never estimated.
- The interface does not fabricate plan names, sizes, prices, durations or availability. This remains a read-only catalogue; purchases, wallet debits and payment operations remain disabled.


## Run 16 — customer-facing service information interfaces (2026-12-28)

- Added a clear **View service details** action to each of the 16 catalogue cards.
- Added an accessible, mobile-responsive detail panel with service-specific availability, prerequisites and plain-language boundaries.
- Data bundles accurately distinguish the authenticated read-only VTUAgent catalogue from purchasing; other services remain pending until their supplier, authorisation and fulfilment checks are complete.
- The panel is information-only: it does not collect phone, meter, smartcard, bank, card-code or account credentials and cannot create orders or charge customers.
- Added a regression contract for coverage of all 16 services, safe text rendering, keyboard-accessible controls, cache versioning and the disabled financial boundary.

**Run 16 boundary:** this is a service-information interface, not checkout or provider activation. Wallet funding, supplier purchases, refunds, airtime-to-cash and withdrawals remain disabled.


## Run 17 — customer support request tracking (2026-12-28)

- Customer support history now shows a short reference for each of the customer's own recent requests, alongside its submission date and a customer-friendly status label.
- Added a manual refresh control so a signed-in, email-verified customer can reload the latest ten requests without leaving the page.
- Status rendering uses a fixed allowlist of readable labels; unexpected database values are shown as **Submitted** rather than copied into the interface.
- Ticket content and references are rendered with text nodes. The existing customer RLS scope is retained; no staff-only records or other customers' requests are exposed.
- The interface clearly states that staff replies are not available in this view yet. No database migration, staff messaging, financial operation or supplier purchase was introduced.
- Updated the data-bundles service description to explain that supported networks share one catalogue, with no separate MTN/Airtel featured block.
- Added regression coverage, bumped the public app-shell cache to v17 and versioned the updated app assets.

**Run 17 boundary:** customer support history is read-only apart from the existing verified-user ticket submission flow. Refresh does not create or alter tickets. Payments, wallet funding, purchases, refunds, airtime-to-cash and withdrawals remain disabled.


## Run 18 — secure order-creation gate verification (2026-12-28)

- Revalidated the existing `create-order` Edge Function's POST-only method check, Supabase user-session verification and explicit HTTP 503 `VENDING_NOT_CONFIGURED` response.
- Expanded regression checks to prevent provider/network calls, database writes, request-body-trusted order data or privileged credentials from entering the disabled scaffold.
- Extended local Edge Runtime smoke tests to assert GET returns 405 and unauthenticated POST returns 401.
- No order creation, confirmation challenge consumption, payment intent, supplier request, migration, production Supabase change or provider configuration was performed.

**Run 18 boundary:** this is a security gate and regression-verification run, not checkout activation. Server-side PIN/passkey verification, eligible adult-owned provider approval and full sandbox evidence remain mandatory. Payments, wallet funding, purchases, refunds, successful receipts and payouts remain disabled.


## Runs 41–45 — support replies and isolated Node.js 22 transaction authentication (2026-12-29)

- Added append-only customer support replies in a repository migration. Customers can read replies only for their own tickets. Authenticated owner/admin/support staff can read and insert replies only when the existing role helper confirms AAL2; author identity must match the signed-in user.
- Added customer-visible reply history and an AAL2-checked staff reply form. Text is rendered with DOM text nodes; browser roles cannot update or delete reply history.
- Added a separate Node.js 22 transaction-authentication service using exact pinned `@simplewebauthn/server@14.2.1` and `argon2@0.45.3` dependencies, a genuine npm lockfile and a verified complete dependency tree.
- Implemented Argon2id PIN enrollment/verification, WebAuthn registration and transaction-authentication routes, user-bound expiring challenges, atomic one-time completion, persistent per-user throttling, pending-challenge caps and a recovery route that revokes credentials without authorizing transactions.
- Node.js 22 CI passed native Argon2id hash/verify, SimpleWebAuthn option generation and 13 service tests. WebAuthn route tests use injected verifier fixtures; genuine authenticator-signed known-answer/integration testing remains required before production approval.
- Added private authentication tables and service-only RPCs. The new 14-assertion pgTAP test passed in the complete 174-test local database suite. Full branch validation and fail-closed Edge Function smoke tests also passed.
- The Node.js service is not deployed or connected to production. The local Supabase Edge Runtime remains Deno 2.1.4 and was not modified. No production migration or Edge Function deployment, provider activation, payment, supplier purchase or money movement was performed. Existing financial endpoints remain fail-closed.

- Updated the existing support-form regression assertion to reflect the newly available staff reply history.
