# Transaction safety implementation specification

**Status: IMPLEMENTATION SPECIFICATION — NOT A LIVE PAYMENT OR VENDING SYSTEM.**

This specification covers the next five engineering workstreams. It deliberately does not activate customer purchases, payment collection, supplier debits, refunds, wallet funding, receipts or payouts. The current production providers are not yet verified as approved for live use, and transaction PIN/passkey cryptographic verification is not ready.

## Workstream 1 — secure order creation

### Trusted sequence
1. Require a valid Supabase user JWT; derive the customer ID from the verified token, never from request JSON.
2. Accept only a strict allowlist of fields: service type, catalogue item ID, recipient details, idempotency key and confirmation challenge reference. Reject unknown keys, oversized values and malformed input.
3. Read the active catalogue item and current price server-side. Never accept a client-supplied price, provider name, status, profit, discount or payment state.
4. Validate service-specific recipient data and ensure the selected item supports the requested operator/service.
5. Require a verified, unexpired, single-use customer confirmation challenge bound to the exact customer, product, recipient, amount, currency and idempotency key. PIN/passkey verification must be performed by a compatible, maintained server-side cryptographic implementation before the challenge can be marked verified.
6. In one database transaction, consume the challenge and create one `awaiting_payment` order. The database unique constraint on (user_id, idempotency_key) prevents duplicate orders. Safe retry returns the existing order without creating a second one.
7. Do not call a supplier from order creation. Do not set `paid`, `processing` or `successful` from browser input.
8. Keep the endpoint fail-closed until the adult-owned provider and cryptographic release gates are met.

### Required negative tests
Unauthenticated request, other user's order, disabled catalogue item, stale price, unknown product, invalid recipient, altered amount, altered recipient, missing/unverified/expired/replayed challenge, duplicate idempotency key, malformed JSON, oversized payload, and unexpected database error.

## Workstream 2 — payment verification

### Payment state is separate from order creation
- Create a payment intent server-side with a cryptographically unpredictable unique reference bound to one order.
- Send only the exact server-calculated amount and currency to the payment provider.
- Never treat a browser redirect, client callback, screenshot or frontend success flag as payment evidence.
- Verify webhook authenticity using the provider's documented signature scheme and the raw request body where required.
- Fetch/verify the transaction server-side with the provider. Match merchant account, reference, amount, currency, final status and order association exactly.
- Persist provider event IDs with a uniqueness constraint. Apply the payment ledger entry and order transition atomically and idempotently.
- A duplicate webhook must be acknowledged safely without a second credit or state transition.
- Invalid signatures, unknown references, amount/currency mismatches and out-of-order events must be rejected or quarantined for reconciliation.
- Keep payment webhook returning `503 WEBHOOK_NOT_CONFIGURED` until a provider is approved and the complete verifier passes sandbox tests.

### Required negative tests
Invalid signature, modified raw body, replayed event, duplicate event ID, wrong merchant account, wrong amount, wrong currency, wrong reference, event for another user/order, pending/failed event, browser-only redirect, provider verification timeout and provider API outage.

## Workstream 3 — supplier fulfilment and reconciliation

- Only a payment-verified order may be submitted to an approved supplier.
- Use a provider adapter with a stable idempotency key derived from the order and operation. Keep supplier credentials server-side.
- Store the supplier request identity and provider reference without logging secrets or unnecessary personal data.
- A supplier acknowledgement or HTTP 2xx is not delivery. Treat accepted/processing/unknown as pending.
- Verify supplier webhook signatures against the raw body, validate event type/reference/account and persist event IDs uniquely.
- On timeouts, query the original supplier using the same idempotency key/reference. Never blindly submit a second purchase.
- A paid order with unknown supplier outcome becomes `reconciliation_required`; do not automatically fail over to another supplier.
- Only a final, authoritative supplier completion state may move an order to `fulfilled`.
- Maintain a reconciliation queue comparing payment provider, supplier provider, internal order and ledger records.

### Required negative tests
Supplier timeout after acceptance, duplicate submit, duplicate callback, forged callback, wrong provider reference, unknown status, pending state, failure, provider outage, and contradictory payment/supplier records.

## Workstream 4 — refunds and reversals

- A failed supplier order does not automatically mean a customer refund has settled.
- Determine refund eligibility from verified payment and supplier outcomes plus the published customer policy.
- Create one refund case tied to the original order and payment reference. Record reason, amount, currency, actor and timestamps.
- Submit refunds only through the approved payment provider's documented refund API, using an idempotency key where supported.
- Verify refund status server-side and reconcile against provider records/settlement. Do not mark `refunded` based only on a request being accepted.
- Keep pending, failed, reversed and disputed outcomes distinct. Do not allow a refund amount to exceed the original captured amount or create duplicate refunds.
- Require adult-owner/authorised staff review for manual adjustments, with MFA, role checks and immutable audit records.
- Never use a supplier wallet balance, expected commission or customer wallet display as proof that a bank refund has settled.

### Required negative tests
Duplicate refund request, amount greater than captured amount, refund for unpaid order, refund for another user's order, provider timeout, pending refund, failed refund, duplicate refund webhook, partial refund and disputed/chargeback event.

## Workstream 5 — receipts and customer records

- Generate a receipt only after the payment is verified and supplier fulfilment is final and independently confirmed.
- A receipt must have a unique, non-guessable receipt number and immutable links to the order, payment reference and supplier reference.
- Show service/product, masked recipient, amount, currency, fees, final status, completion timestamp and support reference. Never show secrets, full bank details or authentication material.
- Pending/processing orders show a status update, not a successful receipt. Failed orders show a failure notice and refund state separately.
- PDF generation and WhatsApp sharing must use the same server-authoritative receipt data; client-side edits cannot change the record.
- Receipt downloads must enforce ownership or authorised staff access. Record receipt creation/download events where appropriate.
- Reissuing a receipt must return the same immutable receipt, not create another transaction or receipt identity.
- Do not issue a success receipt for payment success alone if supplier delivery is not confirmed.

### Required negative tests
Receipt requested before payment, before fulfilment, for another user, with altered amount/recipient, duplicate generation, guessed receipt ID, failed supplier order, pending supplier order, refund-pending order and expired/unauthorised download link.

## Cross-cutting release gates

1. Eligible adult legal account holder completes provider onboarding and confirms terms, business eligibility and live approval.
2. Confirm actual hosted Edge Runtime compatibility and implement maintained PIN/passkey verification. The browser must never be trusted to mark a challenge verified.
3. Complete sandbox payment and supplier tests for all positive, negative, duplicate, timeout, replay, reconciliation and refund cases.
4. Verify production database migration history and backup before any migration. Do not rerun the original core migration.
5. Keep bank-account encryption, staff MFA, owner-only financial isolation, webhook monitoring, rate limiting, privacy/legal review and incident response as release blockers.
6. Perform adult-owner sign-off, controlled low-value live test only after provider approval, then reconciliation and rollback review.
7. Do not accept customer funds or enable real vending until every gate is recorded as passed.

## Current WhipSub status

- VTUAgent catalogue: authenticated read-only catalogue call returned 144 active plans in the user's deployed site. This proves catalogue retrieval only.
- PR #16 and PR #18: merged after both `validate` and `database-tests` passed. PR #18 adds bounded streaming reads and strict plan-field validation. The latest Edge Function version still needs separate deployment in Supabase.
- `create-order`: deliberately returns 503 `VENDING_NOT_CONFIGURED`.
- `payment-webhook`: deliberately returns 503 `WEBHOOK_NOT_CONFIGURED`.
- `admin-update-order`: deliberately returns 503 `ADMIN_FLOW_NOT_CONFIGURED`.
- Paystack: test mode / awaiting review previously reported; live approval and configuration are not verified.
- VTUAgent: API account and read-only catalogue access are verified; purchase operation, wallet debit, delivery, refund and reconciliation are not verified.
- Transaction PIN/passkey verification: not implemented; runtime compatibility remains blocked.
- Payout bank-account encryption: not implemented; payouts remain disabled.

**Release decision: NO LIVE CHECKOUT, NO CUSTOMER MONEY COLLECTION, NO SUPPLIER PURCHASES, NO SUCCESS RECEIPTS, NO PAYOUTS.**


## Verified engineering status — 2026-12-16

- PR #20 merged with four credential-storage database assertions; CI run #300 passed both validation and database tests.
- PR #21 merged to record the scope and limitations of those tests; CI run #302 passed both validation and database tests.
- These merges do not implement PIN hashing/verification, WebAuthn assertion verification, payment processing, supplier purchases, refunds or payouts.
- The current local Edge Runtime's Deno 2.1.4 compatibility gap remains unresolved. Hosted runtime version is not verified. Do not add an unreviewed cryptographic dependency or write a custom cryptographic implementation.
- The read-only VTUAgent catalogue is the only supplier integration demonstrated. The latest hardened function still needs separate production Supabase redeployment confirmation.
- All write/financial endpoints remain fail-closed. The release decision remains unchanged: no live checkout, no customer money collection, no supplier purchase, no successful receipt and no payout.


## Run 18 — secure order-creation gate verification (2026-12-28)

- Rechecked the existing `create-order` Edge Function: POST only, authenticated Supabase user required, invalid sessions rejected, and HTTP 503 `VENDING_NOT_CONFIGURED` remains the response for authenticated callers while transaction confirmation and approved provider integration are unavailable.
- Strengthened regression coverage to prevent supplier/network calls, database mutations, privileged credentials or browser-trusted order data from entering the disabled endpoint.
- Extended local Edge Runtime smoke coverage to verify non-POST order requests return 405 and unauthenticated POST requests return 401.
- No order is inserted, no confirmation challenge is consumed, no payment intent is created, and no supplier request is sent. No database migration, production Supabase change or provider configuration is included.

**Run 18 boundary:** secure order creation remains a blocked release workstream, not an enabled checkout feature. A maintained, runtime-compatible server-side PIN/passkey verifier, verified adult-owned provider onboarding and complete sandbox tests are still required before order creation can be enabled. All financial endpoints remain fail-closed.
