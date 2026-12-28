# Run 19 — payment verification gate

**Status: SECURITY/REGRESSION GATE ONLY. Payment processing is not implemented or enabled.**

## Required evidence before a future payment webhook can process an event

1. Verify the provider's documented signature over the exact unmodified raw request body; reject missing, malformed, invalid and stale signatures.
2. Apply timestamp tolerance and replay protection. Persist provider event IDs under a unique provider/event constraint.
3. Independently query the provider server-side. A browser redirect, client callback, screenshot or frontend status is never payment evidence.
4. Match amount, currency, merchant account and order reference exactly against the immutable server-created order and the provider's final captured transaction.
5. Handle duplicate and out-of-order events idempotently. A duplicate must not create another ledger entry or state transition.
6. Apply payment ledger posting and order transition atomically. Quarantine unknown references, mismatches and ambiguous outcomes for reconciliation.
7. Keep provider credentials in managed server-side secrets. Do not log raw credentials, payment instrument data or unnecessary personal data.
8. Verify sandbox positive and negative cases, including invalid signature, modified body, replay, duplicate event, wrong merchant, wrong amount/currency/reference, pending/failed status, timeout and provider outage.

## Current implementation verified by Run 19

- `payment-webhook` accepts only POST; other methods return 405.
- POST deliberately returns HTTP 503 `WEBHOOK_NOT_CONFIGURED`.
- The disabled scaffold does not parse a request body, verify signatures, call a provider, write a database record, post a ledger entry or change an order.
- `create-order` remains disabled with `VENDING_NOT_CONFIGURED`; no payment intent or customer charge can be initiated.

## Explicit boundary

Run 19 adds a repository regression contract and documentation only. It does not configure Paystack, use credentials, send a payment, create a payment intent, alter production Supabase, apply a migration, collect customer funds or enable checkout.

**Release decision: NO PAYMENT PROCESSING, NO CUSTOMER MONEY COLLECTION, NO LIVE CHECKOUT.** Adult account-holder/provider approval, maintained server-side verification, sandbox evidence and reconciliation remain mandatory.
