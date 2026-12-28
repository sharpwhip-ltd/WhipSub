# Run 20 — supplier-fulfilment gate

**Status: REGRESSION GATE ONLY. No supplier purchase adapter or fulfilment runtime is implemented.**

## Required controls before supplier fulfilment can be enabled

1. Submit only an order whose payment is independently verified and whose immutable order snapshot has passed server-side validation.
2. Use an approved supplier adapter with explicit product/operator capability checks and server-side credentials.
3. Bind one stable idempotency key to the order and supplier operation. A retry must query the original operation before any resubmission.
4. Treat accepted, queued, processing, HTTP 2xx, timeout and unknown responses as non-final. A timeout after submission is an unknown outcome.
5. Verify supplier webhook signatures over the raw body, provider account, event type and exact provider reference; deduplicate event IDs.
6. Query the original supplier after ambiguous outcomes. Never automatically fail over to a second supplier while the first result is unknown.
7. Move an order to `fulfilled` only after authoritative final completion evidence. A supplier acknowledgement alone is not delivery.
8. Reconcile supplier records against the internal order, verified payment, event log and ledger. Quarantine contradictory records as `reconciliation_required`.
9. Generate a successful receipt only after payment and supplier fulfilment are independently verified. Pending or failed states must not produce a success receipt.
10. Complete sandbox tests for duplicate submission/callback, forged callback, wrong reference, timeout-after-acceptance, pending, final success/failure, outage, reconciliation and secret redaction.

## Current implementation verified by Run 20

- The VTUAgent Edge Function remains authenticated and GET-only. Its only supplier request is `GET /v1/data/plans`.
- Its response explicitly declares `read_only_catalogue_check` and `purchaseOperationsPerformed: false`.
- The supplier adapter runtime is still not implemented. No supplier purchase, debit, fulfilment callback processing or refund operation is available.
- Payment verification and secure order creation remain fail-closed; therefore there is no eligible paid order to submit to a supplier.
- A successful receipt remains gated on final, authoritative supplier fulfilment.

## Explicit boundary

Run 20 adds a repository regression contract and documentation only. It does not call VTUAgent, use supplier credentials, submit a purchase, debit a supplier wallet, change production Supabase, apply a migration, create a customer order or enable fulfilment.

**Release decision: NO SUPPLIER PURCHASES, NO CUSTOMER MONEY MOVEMENT, NO SUCCESS RECEIPTS.** Adult account-holder/provider approval, payment verification, sandbox evidence and full reconciliation remain mandatory.
