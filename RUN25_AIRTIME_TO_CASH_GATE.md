# Run 25 — airtime-to-cash safety gate

**Status: NOT ACTIVATED.** The customer catalogue may describe the service, but no airtime-to-cash intake, conversion, settlement or payout operation is available.

## Required controls before any future launch
- Confirm legal and provider eligibility with the adult account holder and the selected network/provider.
- Verify the source airtime transaction independently with the provider; never trust screenshots, SMS text or customer-supplied claims as settlement evidence.
- Bind every request to a unique server-generated reference and idempotency key.
- Define transparent fees, limits, reversals, complaint handling and settlement timing only after provider contracts and legal review.
- Detect duplicate claims, recycled references, account takeover and inconsistent ownership; retain auditable evidence without exposing sensitive identifiers.
- Do not accept bank details in the browser until an approved encrypted server-side storage and key lifecycle exist.
- Keep payouts disabled until verified provider settlement, reconciliation and separate adult-owner approval.

## Current evidence
The website labels the service Not activated and does not request phone, bank or payout details. The admin update endpoint returns `ADMIN_FLOW_NOT_CONFIGURED`; payout-account browser access is revoked. The 5–15% fee range is a proposal only; it is not an approved price or configured tariff.

**Release decision: no airtime-to-cash intake, no conversion, no payout and no customer money movement.**
