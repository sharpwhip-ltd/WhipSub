# Run 23 — VTUAgent purchase and fulfilment boundary

**Status: AUTHENTICATED READ-ONLY DATA CATALOGUE ONLY; PURCHASE ADAPTER NOT IMPLEMENTED.**

## Delivered in the repository
- The existing Edge Function accepts authenticated, email-verified GET requests and calls only the VTUAgent data-plan catalogue endpoint.
- Its response explicitly reports `mode: read_only_catalogue_check` and `purchaseOperationsPerformed: false`.
- The function validates and bounds catalogue data, does not expose the supplier key, and never creates an order or debits a supplier wallet.
- A supplier-independent adapter contract defines capabilities, validation, idempotent submission, lookup, webhook verification, status normalisation and reversal/reconciliation.

## Required purchase adapter before activation
- Obtain current official VTUAgent write API documentation and adult account-holder confirmation of purchase permissions, test/live environments, fees, wallet funding and refund process. Do not infer an endpoint or request format from the read-only catalogue API.
- Implement the adapter server-side only, with authenticated customer ownership, exact product/recipient/amount checks, order-bound idempotency, signed webhook verification and authoritative transaction lookup.
- Treat timeout or accepted/pending as unknown. Query the original supplier before retry; never send an ambiguous order to a second supplier.
- Only verified final delivery may mark the order fulfilled and permit receipt creation.
- Add sandbox tests for duplicate requests, timeouts, pending, failure, callback forgery/replay, provider mismatch, outage and reconciliation.

## Evidence and boundary
The current catalogue integration is not a purchase integration. No supplier write endpoint, purchase credential, live fulfilment callback or production adapter is implemented or approved. Run 23 therefore completes the safe integration contract and regression gate only; supplier purchases remain disabled.
