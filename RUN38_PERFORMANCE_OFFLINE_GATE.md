# Run 38 — performance and offline resilience gate

**Status: PERFORMANCE BUDGETS AND FIELD MEASUREMENTS NOT SIGNED OFF.**

## Acceptance requirements
- Establish measured mobile targets for first load, interaction readiness, layout stability and catalogue response time.
- Test on constrained mobile data, low-memory Android devices and intermittent connections.
- Cache only public static assets; never cache authenticated API responses, wallet/order data, support records, tokens or private receipts in the service worker.
- Show clear offline and retry states; never imply a financial action succeeded while its outcome is unknown.
- Avoid duplicate submissions after reconnect; require server-side idempotency for any future transaction.
- Confirm updates do not strand users on incompatible cached application versions.

## Boundary
No financial offline queue, background purchase, automatic retry or transaction replay is enabled.

**Release decision: FIELD PERFORMANCE NOT VERIFIED.**