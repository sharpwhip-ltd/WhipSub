# Run 3 — Payment and wallet foundation

**Status: SAFE FOUNDATION REVIEWED; LIVE PAYMENTS AND MONEY MOVEMENT NOT IMPLEMENTED OR ENABLED.**  
**Checkpoint: 26 December 2026**

This run establishes and verifies the safe foundation only. It does not connect Paystack, accept customer funds, create a live checkout, credit a wallet, purchase supplier services, issue refunds, or withdraw money. Those actions remain blocked until the authorised adult account holder completes provider, legal, security, production-database and end-to-end approvals.

## Existing repository foundation

- Wallet balances are stored as integer kobo, constrained to non-negative values. Wallet ledger entries require positive amounts and a unique reference.
- The financial journal has unique idempotency keys and unique provider-event identity, balanced journal posting, and append-only mutation guards.
- Provider-event processing has a unique provider/event pair and service-role-only claim/completion functions in the repository migration set.
- Order verification guards make verified payment and confirmed supplier-delivery evidence immutable and add unique provider/supplier references.
- Finance-operation requests use idempotency keys and require verified provider settlement evidence before settlement.
- Existing pgTAP coverage checks that browser/customer roles cannot post journals or directly mutate finance operations, and that protected finance data is owner-scoped.
- The customer website continues to show the wallet as **Not activated**. Funding and withdrawals remain disabled.

## Production evidence checked

- The connected production project currently lists only the authenticated, read-only `vtuagent-data-plans` Edge Function as active. The repository's `create-order`, `payment-webhook` and `admin-update-order` functions are not listed as deployed production functions.
- The production migration-history endpoint currently reports 12 migration entries. The repository contains additional migrations, including order-verification and provider-event processing migrations. Do not infer that every repository migration is applied to production; the adult project operator must compare the actual schema, migration history and a verified backup before any migration is applied.
- Production schema inspection confirms RLS is enabled on wallets, wallet ledger, orders and financial journal tables. Anonymous reads and customer writes are denied; authenticated reads remain subject to owner-only policies.
- The production wallet ledger and order tables currently have no records. This is not evidence of a tested payment flow.
- No payment initiation, signed payment webhook, wallet-credit, supplier-purchase, refund or payout Edge Function was found deployed in the production function list.

## Required gates before a future live implementation

1. Adult account holder confirms business eligibility, account ownership, provider approval and the applicable legal/policy requirements.
2. Paystack test credentials and webhook configuration are independently checked by the adult account holder; secrets remain in server-side secret storage and are never pasted into chat or committed.
3. The adult operator verifies production database backup, migration history and schema parity before applying any missing migration.
4. Provider webhook signatures, event identity, replay handling, amount/currency matching, payment-to-order binding and settlement reconciliation receive independent review and automated tests.
5. Wallet credits and debits are derived only from verified provider events and balanced journal postings. Browser-supplied amounts, references or payment-success claims are never trusted.
6. Duplicate callbacks, retries, timeouts, out-of-order events, reversals, refunds and reconciliation exceptions are tested in an isolated environment.
7. Owner/admin access, MFA/AAL2, audit trails, payout-account encryption and managed key lifecycle are verified.
8. Full Android/mobile browser, accessibility, failure-recovery and provider sandbox end-to-end tests pass before any separately authorised release.

## Run 3 release boundary

- No live checkout or customer funds.
- No wallet funding, balance mutation or withdrawal.
- No supplier purchase or fulfilment.
- No live refund or airtime-to-cash payout.
- No provider secret, bank detail, OTP or identity document is required in this repository change.
- A green CI run proves repository checks only; it does not prove provider approval or production readiness.
