# Run 25 — airtime-to-cash risk and settlement gate

**Status: NOT ACTIVATED; NO AIRTIME-TO-CASH SUPPLIER, CASHOUT OR BANK-PAYOUT WORKFLOW.**

## Proposed workflow
1. Confirm the adult-owned provider is legally and contractually authorised to accept airtime conversion and pay out funds in the supported Nigerian networks.
2. Show the customer the exact network, airtime amount, proposed fee, net payout, limits, expected processing state and cancellation/reversal rules before any submission.
3. Verify the source airtime transfer with the provider; never treat a customer screenshot, SMS text or self-reported transfer as proof.
4. Create an immutable request and provider reference; reconcile provider confirmation and settlement independently.
5. Record fees, supplier costs, reversals, disputes and payout obligations in the financial ledger. Only report completion after authoritative settlement evidence.
6. Route exceptions to an authorised adult operator; do not auto-retry ambiguous transfers or pay out twice.

## Fee and risk controls
- The previously discussed **5–15% fee range is a proposal only**, not a configured tariff or guaranteed quote. Any actual rate must be approved by the adult business owner and confirmed against provider charges, taxes and applicable Nigerian rules.
- Set provider-backed minimum/maximum limits and per-customer/network velocity limits only after official terms are verified.
- Detect self-funded loops, repeated phone/account identities, suspicious transfer patterns, chargebacks, reversals and mule-account indicators; retain a review and appeal path.
- Require transaction authentication, server-side idempotency, provider lookup, audit events and independently verified settlement.
- Do not collect bank details until payout-account encryption, key rotation, access controls and recovery have been independently implemented and reviewed.
- Keep airtime-to-cash, wallet funding, refunds and withdrawals disabled until provider approval, legal review, payout security and end-to-end sandbox tests pass.

## Evidence and boundary
The current public service description says airtime-to-cash is not activated and collects no phone or bank details. No provider, fee, payout route or settlement guarantee is configured. This run records the complete safe workflow and release gate; it does not transfer airtime or money.
