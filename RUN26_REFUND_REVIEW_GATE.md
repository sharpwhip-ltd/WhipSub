# Run 26 — refund review and settlement gate

**Status: REQUEST/APPROVAL FOUNDATION ONLY. No refund execution is activated.**

## Required controls
1. A refund request must reference an existing order and independently verified original payment.
2. Calculate the refundable amount from trusted payment, prior refund and ledger evidence; reject over-refunds and currency mismatches.
3. Use a stable idempotency key and immutable request details. A repeated key with changed details must fail.
4. Separate requester and reviewer; the requester cannot approve their own request.
5. Approval or rejection must be audited with reviewer, timestamp and reason.
6. Mark settled only after a verified provider settlement event is linked; never treat approval, an API acknowledgement or a screenshot as payment.
7. Reconcile the provider event with the corresponding ledger entry and quarantine mismatches.
8. Keep the customer-facing refund execution endpoint unavailable until provider sandbox tests, legal review and adult-owner authorisation pass.

## Current evidence
The finance_operations migration provides request/review/settlement evidence constraints and server-only mutation design. The admin endpoint remains `ADMIN_FLOW_NOT_CONFIGURED`; no external refund call is available.

**Release decision: no refund API call, no bank transfer and no ledger settlement from an unverified claim.**
