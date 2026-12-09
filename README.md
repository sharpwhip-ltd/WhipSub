# WhipSub — deployable website and backend foundation

## Read this first
This is real source code, not a screenshot or a fake checkout. The responsive customer website is deployable as a static website. Supabase authentication/database code is included but requires your own Supabase project configuration. Live vending, payment collection, OTP delivery, airtime-to-cash and bank payouts are **not activated** because no approved supplier/payment/SMS credentials were supplied. Checkout intentionally remains unavailable. Do not collect customer funds until the relevant integrations are implemented and end-to-end tested.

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
A real VTU aggregator and approved payment provider must be selected. Add supplier/payment calls only in server-side Edge Functions. Validate webhook signatures, use idempotency keys, verify payments before fulfilment, reconcile supplier status, implement refunds and fraud controls, and test in sandbox. TV/electricity require supported provider products. Airtime-to-cash and bank payouts require separate provider approval and risk checks. Phone OTP requires an SMS provider. Never put service-role keys or provider secrets in browser code.

## Current feature status
- Website layout, responsive navigation and additive dashboard style compatibility layer: implemented in the development branch.
- Expanded proposed catalogue: broadband, gift cards, domains, hosting, business email, online learning, authorised exam services, cloud storage, graphic design and international airtime; all remain unavailable until suppliers, permissions and delivery are verified.
- PWA manifest and service worker: included; PWA behaviour depends on HTTPS hosting and browser support.
- Supabase auth client: implemented but requires configuration and testing.
- Database schema/RLS: the original core migration has already been applied once to the existing WhipSub Supabase project. New migrations remain unapplied and require review; never rerun the core migration.
- Customer wallet balance/ledger: original schema only; no funding/withdrawal logic activated. A separate append-only double-entry business ledger is now prepared in a new migration.
- Customer receipt history UI: prepared to read protected receipt records, print/save through the browser's PDF dialog, and share a receipt summary through WhatsApp. Requires the new receipt migration and a trusted delivery-confirmation function.
- Airtime/data/TV/electricity: catalogue schema and UI descriptions only; supplier integration not activated.
- Airtime-to-cash and bank payout: schema only; provider integration not activated.
- Referral programme: schema only; eligibility/crediting logic not activated.
- Owner dashboard: a role-gated private dashboard shell now reads protected financial summary, daily and monthly activity, and notifications. Owner/finance roles can see financial reports; admin/support roles see only their permitted notification area. It remains untested against an applied database migration and has no live provider events yet.
- Receipt database migration: `supabase/migrations/202612090001_customer_receipts.sql` is new and has not been applied. It allows customers to read only their own receipts; client-side inserts are denied. A trusted server function must create a receipt only after a successful order and confirmed supplier delivery.
- Owner access/notification migration: `supabase/migrations/202612090002_owner_access_notifications.sql` adds a security-definer role-check helper, role-limited read policies, and private role-targeted notifications. It has not been applied. No client can assign admin roles or create notifications. The first owner role must be provisioned by an eligible adult through a trusted, audited Supabase administrative process; never expose service-role credentials in the browser.
- The existing `payout_accounts.account_number_encrypted` field is not encrypted despite its name, so it is deliberately excluded from privileged dashboard reads. A proper encrypted payout-account design is still required.
- Financial ledger migration: `supabase/migrations/202612090003_financial_ledger.sql` adds immutable double-entry journal entries, balanced debit/credit validation, idempotent server-only posting, role-limited read access, and lifetime, daily and monthly reporting views, including net profit after refunds and all recorded expenses. The migration has been repaired and hardened on the development branch but remains unapplied and untested against Supabase. Net profit subtracts refunds, supplier costs, payment fees and operating expenses; it has not been applied or tested against Supabase. The available-bank-cash figure is an accounting estimate based only on posted entries; it is not a live bank balance and cannot authorise withdrawals by itself.
- Order verification guard migration: `supabase/migrations/202612090004_order_verification_guards.sql` adds separate payment-verification and supplier-delivery evidence fields, unique provider-reference protections, immutable evidence after first verification, a database trigger that blocks a new successful order unless both sides are confirmed, and audit-log entries for security-relevant order changes. It also tightens receipt creation. It remains unapplied and requires review/testing.
- Provider event processing migration: `supabase/migrations/202612090005_provider_event_processing.sql` adds a server-only idempotency registry with payload-digest mismatch detection, expiring processing leases, fresh claim tokens to prevent stale workers completing a reclaimed event, and restricted event visibility. It stores a digest and outcome code rather than raw webhook payloads. It does not enable any provider; it remains unapplied and requires database-level concurrency testing.
- Refund/expense workflow migration: `supabase/migrations/202612090006_finance_operations.sql` adds auditable refund and expense requests, amount/order checks, separation between requester and reviewer, owner-only settlement confirmation, and server-only mutations. Settlement can be recorded only when linked to a processed provider-event receipt with the explicit `settlement_succeeded` outcome; callers cannot supply arbitrary settlement references. It does not itself move money or post ledger entries. It remains unapplied and requires database-level role/transition tests.
- Financial event reconciliation migration: `supabase/migrations/202612090007_financial_event_reconciliation.sql` adds an owner/finance read-only view matching provider-event records to financial journal entries and flagging unmatched events or journals. This is internal reconciliation only, not a bank statement or proof of withdrawable cash. It remains unapplied.
- Trusted receipt creation migration: `supabase/migrations/202612090008_trusted_receipt_creation.sql` adds a service-role-only, idempotent function that accepts only an order ID and derives every receipt field from the order. It refuses to create a receipt unless payment verification and supplier delivery evidence are both present. It remains unapplied and must be tested locally before any production migration.
- Database regression tests: `supabase/tests/financial_controls.test.sql` uses pgTAP to check receipt access, server-only ledger posting, append-only journal guards, and a controlled cash/reserve/obligation example. Run it against a disposable local Supabase database with `supabase test db`; these tests have not yet been run against a database.
- The order-verification migration's audit-trigger SQL delimiter was corrected after manual source review; the earlier static checks had not detected that syntax issue. All seven new migrations still require SQL review and execution against a non-production test database before production use.
- Owner dashboard UI: the private workspace is hidden unless the signed-in user has an authorised role in `admin_users`. The browser only reads protected Supabase views and role-scoped notifications; it cannot post ledger entries or assign roles. Financial values remain unavailable until migrations are reviewed/applied and verified entries are posted.
- Ledger account categories separate service revenue, refunds/reversals, supplier costs, payment fees, operating expenses, provider clearing, unrestricted settled bank cash, restricted reserves, supplier prepaid balances, customer wallet liabilities, supplier payables and payout obligations. A transfer into the separate restricted-reserve account reduces unrestricted bank cash; the available-cash estimate subtracts outstanding obligations but does not deduct that reserve a second time. Owner drawings are classified as equity movements, not business expenses.
- OTP via SMS: not included; email verification can be configured through Supabase.

The GitHub Pages workflow now grants `actions: read` so the deploy action can query the uploaded `github-pages` artifact. The earlier failed run successfully uploaded the artifact but the deploy step could not see it through the Actions API. Re-run after merging the workflow fix to verify.

A development-branch GitHub Actions workflow is configured to check JavaScript syntax, migration safeguards, finance-operation controls, reconciliation view, protected dashboard data connections and the 16-card catalogue without deploying the branch to the live site. The most recent changes are awaiting their workflow result; do not treat the checks as passed until GitHub reports success. Apply new migrations only once and in timestamp order after review. Do not rerun the core migration. See `DEPLOYMENT_CHECKLIST.md` before launch.
