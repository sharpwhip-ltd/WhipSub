# Run 30 — production release acceptance gate

**Status: NOT APPROVED FOR FINANCIAL PRODUCTION.** A successful repository CI run or static website deployment is not a production financial release.

## Mandatory acceptance evidence
1. Adult legal account-holder and business/provider approvals documented.
2. Production Supabase target, schema and migration history independently reviewed after backup; no blind or duplicate migration replay.
3. Paystack sandbox transaction verification, raw-body signature validation, replay protection and independent transaction lookup passed.
4. Supplier purchase and fulfilment sandbox tests passed, including idempotency, ambiguous timeout, signed callbacks and reconciliation.
5. Customer PIN/passkey verification, recovery, throttling and Android/browser tests passed.
6. Receipt creation tested only after independently verified payment and supplier delivery.
7. Payout data encrypted with a reviewed managed key lifecycle; no plaintext legacy exposure.
8. Owner role provisioned by an eligible adult, MFA/AAL2 verified and access tested.
9. Refund, dispute, privacy, support, incident response and reconciliation procedures reviewed.
10. Accessibility, mobile browser, security, monitoring, backup/restore and rollback checks passed.

## Fail-closed release rule
Until every applicable gate has signed evidence and adult-owner approval, keep checkout, wallet funding, supplier purchases, refunds, airtime-to-cash, referral credits and withdrawals disabled. Do not collect customer funds or describe the system as production-ready.

**Release decision: NO-GO for live financial operations.**
