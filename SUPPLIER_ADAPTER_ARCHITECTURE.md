# Supplier-independent integration architecture

**Status: READ-ONLY VTUAgent CATALOGUE CONNECTED IN CODE; NO WRITE ADAPTER / NOT APPROVED FOR LIVE TRANSACTIONS.**

WhipSub must not depend on one VTU aggregator. VTUAgent is the selected supplier path for the current build, and its authenticated read-only data-catalogue function is implemented. This does not establish that supplier purchase credentials, write endpoints, production deployment/version, fulfilment, refunds or reconciliation are approved or working. VTU.ng remains an alternative research option and is paused pending its support response. Paybeta and other providers are evaluation candidates only.

## Goals

- Keep the customer experience and service catalogue independent of the selected supplier.
- Allow a future approved supplier to be integrated behind a server-side adapter.
- Preserve the same order, payment, fulfilment, refund, ledger and receipt controls regardless of supplier.
- Support a controlled migration to another provider without rewriting customer-facing pages.
- Never treat a timeout, HTTP success, provider acknowledgement, or unverified callback as proof of delivery.

## Required adapter contract

Each provider adapter must implement the same internal operations:

1. `capabilities()`: return explicitly configured service types, networks/operators, product identifiers, supported denominations, limits, currencies and environment.
2. `validateRequest(order)`: validate the immutable order snapshot against the provider's current documented product rules.
3. `submit(order, idempotencyKey)`: submit once using a stable, order-bound idempotency key; return a normalized provider reference and state.
4. `lookup(providerReference)`: retrieve the authoritative provider transaction state.
5. `verifyWebhook(rawBody, headers)`: verify the provider's documented signature over the unmodified request body, with constant-time comparison where applicable.
6. `normalizeStatus(providerPayload)`: map provider-specific states to the internal state machine without inventing success.
7. `refundOrReverse(reference)`: expose only a documented, supported reversal operation; otherwise create a reconciliation task for authorised review.

Adapters must reject unknown product identifiers, unsupported operators, invalid amounts and unexpected currencies. Provider-specific payloads must not leak into the public browser.

## Normalized transaction states

- `created`: internal order exists; no payment or supplier submission implied.
- `awaiting_payment`: order is awaiting verified customer payment.
- `payment_verified`: payment provider event has been authenticated and reconciled.
- `supplier_submitted`: supplier accepted the request for processing; this is not delivery.
- `supplier_pending`: supplier has not yet reported a final outcome.
- `fulfilled`: supplier's authoritative status or independently verifiable fulfilment evidence confirms delivery.
- `failed`: final failure is verified.
- `refund_pending`: a refund/reversal is due or being processed.
- `refunded`: refund settlement is verified.
- `reconciliation_required`: provider state is ambiguous or inconsistent and needs investigation.

Only `fulfilled` may produce a successful customer receipt. Pending, submitted, acknowledged, timed-out, unknown and failed transactions must never generate a successful receipt.

## Provider selection and failover rules

- Select a provider only when its live approval, account ownership, product capability, commercial terms, funding route and operational support have been verified.
- Prefer an explicit configured route by service/operator/product. Do not silently route a customer order to a different product or provider.
- A provider timeout after submission is an unknown outcome, not a failure. Query the original provider using its reference or idempotency key before any retry.
- Never automatically submit the same paid order to a second supplier while the first supplier's outcome is unknown; this can cause duplicate purchases and double charges.
- Fail over only after the original provider's final non-fulfilment state is established and the order/payment/refund policy explicitly permits a controlled retry.
- Maintain per-provider circuit breakers and operational alerts, but do not expose internal supplier credentials or raw errors to customers.
- Record provider selection, request/response hashes, state transitions, operator decisions and reconciliation outcomes in an append-only audit trail. Redact credentials and personal data.

## Security and operational requirements

- All supplier calls, secret keys, webhook verification and provider lookups run server-side.
- Store secrets only in a managed secret store. Never commit credentials or place them in browser JavaScript, static configuration, logs, support tickets or chat.
- Authenticate and authorize every order against its customer; bind idempotency to the immutable order and provider operation.
- Verify webhook signatures against the raw request body, validate event type/account/amount/currency/reference, and process events idempotently.
- Acknowledge verified webhooks promptly, then process state transitions asynchronously and safely.
- Reconcile provider transaction records, internal orders, payment events, refunds and ledger postings. A supplier balance is not WhipSub bank cash or profit.
- Keep customer PIN/passkey approval, payment verification, supplier fulfilment and receipt creation as separate verified stages.
- Require rate limits, replay protection, audit logs, backup/restore checks and alerting before production activation.

## Provider evaluation checklist

Before selecting or activating any supplier for production, the authorised adult business owner must verify directly with that provider:

- Eligibility, minimum age, account ownership and business/KYB requirements.
- Exact KYC/KYB documents, whether CAC registration is mandatory, and who must complete verification.
- Sandbox access, test credentials, test product coverage and sandbox/live differences.
- Live approval process, expected review time and official support escalation route.
- Current airtime, data, TV, electricity and broadband coverage, including operators and distribution-company mappings.
- Product prices, commissions, wallet funding minimums, settlement/refund fees, taxes and other charges.
- API uptime/support commitments, status lookup, idempotency, webhook signatures and rate limits.
- Failed, pending, reversed and disputed transaction procedures and expected resolution times.
- Data protection terms, retention, subprocessors and incident reporting.

Do not rely on marketing pages or a published API reference alone as evidence of approval, service quality, live access or guaranteed commissions. Record the source and date of each confirmed answer.

## Sandbox acceptance tests

A provider adapter cannot be considered ready until automated tests cover:

- Valid order and unsupported product/operator rejection.
- Invalid amount, currency and customer/order ownership rejection.
- Duplicate submission with the same idempotency key.
- Duplicate, forged, malformed and replayed webhook events.
- Payment amount/reference mismatch.
- Supplier accepted-but-pending response.
- Supplier timeout followed by lookup returning pending, fulfilled or failed.
- Confirmed failure and refund/reversal reconciliation.
- Duplicate delivery callbacks and safe retry behavior.
- No successful receipt before verified fulfilment.
- Provider outage and recovery without duplicate supplier submissions.
- Secret redaction and denial of browser access to supplier credentials.

## Current decision and release gate

- VTUAgent: **SELECTED; authenticated read-only catalogue code exists.** The catalogue was historically tested with 144 active plans, but the current hosted function source/version and live response are not independently attested. No supplier write operations are implemented or approved.
- VTU.ng: **ALTERNATIVE RESEARCH ONLY — paused pending provider support on its verification issue.**
- Paybeta: **EVALUATION ONLY — enquiry sent; no response or approval confirmed.**
- Other providers: **NOT YET VERIFIED.**
- VTUAgent read-only catalogue: **IMPLEMENTED IN CODE; historical signed-in test returned 144 active plans.** The current hosted function source/version and latest live response still require independent attestation. It calls only `GET /v1/data/plans`; it does not place purchases or debit the provider wallet.
- Supplier adapter runtime: **NOT IMPLEMENTED.**
- Real payment, supplier fulfilment, wallet funding, successful receipts and withdrawals: **DISABLED.**

This architecture is a safe implementation plan, not evidence that any supplier integration is working. Do not enable live transactions until an eligible adult legal account holder completes the required onboarding, the provider is approved, the adapter passes sandbox and security tests, production secrets and monitoring are configured, and end-to-end reconciliation is independently verified.
