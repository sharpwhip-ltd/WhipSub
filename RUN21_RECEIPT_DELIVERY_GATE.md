# Run 21 — trusted receipts, PDF output and history

**Status: CUSTOMER RECEIPT HISTORY UI IMPLEMENTED; TRUSTED DATABASE FUNCTION AND LOCAL TESTS EXIST; LIVE RECEIPT CREATION NOT ENABLED.**

## Delivered in the repository
- Receipt records are unique per order and receive a server-generated receipt number.
- The trusted database function accepts only an order ID, derives every field from the stored order, and requires successful status plus independently recorded payment and supplier-delivery evidence.
- A retry returns the existing receipt only when its immutable fields still match the order; it never rewrites a receipt.
- Browser customers can read only their own receipt records. Browser insert, update and delete are denied.
- The customer history displays service, amount, delivery date and supplier reference. Print / Save PDF uses the browser print dialog.
- Receipt values are HTML-escaped before being placed in the print document. WhatsApp sharing contains only the receipt number, service, amount and delivery date, not customer or supplier references.

## Release acceptance
- Keep receipt creation unavailable until a real order has both a verified payment event and authoritative supplier delivery evidence.
- Never create a receipt for awaiting-payment, payment-only, pending, failed, reversed or ambiguous orders.
- Test duplicate creation, mismatched order data, cross-customer reads, malformed receipt fields, popup-blocked printing and safe text rendering.
- PDF output is a customer-generated print artefact, not a substitute for a server-side immutable receipt record.
- Do not represent the current zero/empty receipt history as evidence of successful purchases.

## Evidence and boundary
Existing SQL receipt tests cover idempotency, unpaid/no-delivery/failed order rejection and customer isolation. Existing UI supports history, print/save-PDF and limited WhatsApp sharing. Production migration parity, live provider evidence and the trusted delivery callback are not independently verified. No payment or supplier operation is activated by Run 21.
