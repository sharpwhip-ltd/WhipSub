# Payment and supplier integration readiness

**Status: PARTIALLY CONNECTED FOR READ-ONLY CATALOGUE ONLY.** Paystack remains the candidate customer-payment gateway. VTUAgent is the selected supplier integration path and its authenticated read-only data catalogue has been tested. No payment collection, supplier purchase, fulfilment, refund or payout integration is live. VTU.ng is retained below as an alternative provider research option, not the currently connected supplier.

## Provider roles

- **Paystack** is the candidate customer-payment gateway. It collects customer payments and sends payment events; it does not supply airtime or utility products.
- **VTUAgent** is the selected supplier/aggregator path for the current WhipSub build. **VTU.ng** is an alternative researched supplier, not the active integration. Neither supplier replaces the customer-payment gateway.

The providers are candidates only. The genuine adult legal business owner must review current terms, eligibility, fees, settlement timing, supported business types, limits, support arrangements and refund/dispute responsibilities before creating or authorising accounts.

## Paystack — onboarding and payment evidence

Official references:
- [Nigeria compliance requirements](https://support.paystack.com/en/articles/2123970)
- [How to activate a business](https://support.paystack.com/en/articles/2125506)
- [Paystack Terms](https://paystack.com/terms?localeUpdate=true)

Published requirements state:
- New business accounts begin in test mode. Real payments require the applicable business compliance information to be completed and verified.
- Nigerian Starter business details include government-issued identification, BVN and a personal bank account; the information must belong to the same person and match.
- Registered-business onboarding has business-document and beneficial-owner requirements. Director BVN validation uses the NIBSS iGree consent process.
- Paystack's Terms state that a person under 18 may not use Paystack. The WhipSub account must therefore be genuinely owned and operated by an eligible adult legal account holder. Do not enter a minor's identity, borrow another person's identity, or attempt to bypass an eligibility or identity check.

Implementation requirements before any live payment:
1. Use test mode and server-side secrets only. Never place a secret key in the public website, mobile app, source repository, issue, log or chat.
2. Create a server-side payment intent tied to one authenticated customer, one immutable order snapshot, exact amount/currency and an unpredictable reference.
3. Treat the signed provider webhook and a server-side provider verification call as payment evidence. A browser redirect, screenshot, client callback or customer claim is not proof of payment.
4. Verify the exact expected amount, currency, reference, merchant account and successful final status. Reject mismatches and duplicate events.
5. Record provider event IDs and idempotency keys in a durable ledger. Reconcile webhook events against provider transaction lookups and settlement reports.
6. Implement refund/dispute handling and explicit pending, failed, reversed and successful states before production.

## VTUAgent — current supplier integration

Current verified project state:
- The VTUAgent API account application was approved and API access was granted. The account operator generated an API key and stored the supplier credential as a server-side Supabase Edge Function secret; the secret itself must never be copied into this document, browser code, GitHub or chat.
- The repository implementation of `vtuagent-data-plans` calls only `GET https://api.vtuagent.com/v1/data/plans` and requires an authenticated Supabase user session. A historical signed-in website test returned 144 active plans; the current hosted function source/version and latest live response are not independently attested.
- This proves read-only catalogue access. It does **not** prove that the provider wallet is funded, purchase credentials are active, any transaction endpoint works, a purchase is fulfilled, or refunds/webhooks/reconciliation are configured.
- PR #18 is merged after both CI jobs passed. It bounds supplier response reads to 1 MB and 500 plans, validates plan identifiers/names/networks/prices and includes an unauthenticated Edge Runtime smoke test. The updated function still requires a separate production Supabase redeployment; that redeployment is not confirmed.
- The account holder must review VTUAgent's current API terms, permitted business use, wallet funding rules, purchase limits, fees, support, webhook signatures and refund process directly in the official account documentation before any write operation is implemented.
- Never place the VTUAgent API key in the frontend. Never test a live purchase as a substitute for documented sandbox testing.

Required next steps before supplier purchases:
1. Confirm the legal adult account holder and business eligibility directly with VTUAgent.
2. Confirm the provider's documented test/sandbox environment and test credentials, if offered.
3. Implement a server-only adapter with idempotency, strict input validation, provider-reference persistence and safe timeout reconciliation.
4. Verify webhook signature rules from current official documentation before accepting supplier events.
5. Test successful, pending, failed, duplicate, timeout, replay and refund outcomes without customer funds.
6. Keep live supplier writes disabled until provider approval, payment verification, customer confirmation and reconciliation have all passed.

## VTU.ng — alternative provider research (not connected)

Official references:
- [VTU.ng developer documentation](https://developer.vtu.ng/docs)
- [VTU.ng API overview](https://vtu.ng/api/)
- [VTU.ng Terms](https://vtu.ng/terms)

The current developer documentation states:
- Sandbox API keys require approved Tier 2 identity verification.
- Live bill-payment API keys require Tier 2 identity verification and an active Agent Tier.
- The published Tier 2 route asks for identity verification using BVN or NIN. KYB is additionally required for advanced services and elevated corporate limits.
- Sandbox and live environments use different base URLs and different key prefixes. Sandbox simulates providers and does not move real money.
- Write operations require an Idempotency-Key. Secret keys must stay server-side.
- Webhooks use HMAC-SHA256 over the **raw request body**, with the signature in `X-VTU-Signature-256`. Verification must use a constant-time comparison.
- The webhook endpoint should acknowledge quickly (within the provider's stated 10-second delivery window) and process events asynchronously.
- Sandbox purchases return an initial processing response. Sandbox test identifiers can simulate completed, refunded/failed or still-processing outcomes. Sandbox transactions are not persisted like live transactions; use the purchase response and sandbox webhook evidence as documented.

WhipSub onboarding boundary:
- The adult who is the genuine account holder must handle identity verification and decide whether to proceed under the provider's terms. Do not ask a minor to submit their own BVN/NIN or another person's details.
- If verification shows “try again shortly”, do not repeatedly submit identity details, switch identities, or try to work around the check. Stop and use the provider's official support route or retry only when the provider confirms the service is available.
- Do not share BVN/NIN, selfies, OTPs, account screenshots containing personal data, passwords or API keys in this project chat.

## Required end-to-end transaction sequence

1. Customer selects a currently enabled catalogue item and sees a server-priced quote.
2. Customer reviews the exact recipient, product and total; the server creates a short-lived order-bound confirmation challenge.
3. A compatible, maintained server-side PIN/passkey verifier validates the customer's confirmation. The database's atomic challenge-consumption function may then create exactly one pending-payment order.
4. Paystack payment is initiated server-side for that order. The order remains unpaid until signed webhook evidence and server-side provider verification agree on the exact reference, amount and currency.
5. Only after verified payment does the server submit the VTUAgent supplier request, using a stable idempotency key and the exact server-stored recipient/product/price snapshot. This is a future implementation requirement, not a currently available capability; VTUAgent is currently read-only. If the adult account holder later selects VTU.ng instead, its separately documented integration requirements must be reviewed and tested before changing the supplier adapter.
6. Supplier processing is asynchronous. Verify the supplier webhook signature against the raw body, validate event identity and transaction reference, and reconcile the final supplier status.
7. Issue a successful customer receipt only after final supplier delivery is independently verified. A payment success without supplier delivery remains a paid-but-pending order, not a successful delivery receipt.
8. If supplier fulfilment fails or is refunded, follow the documented refund/reversal workflow, reconcile both provider ledgers, and notify the customer accurately.

## Sandbox acceptance matrix

| Scenario | Expected WhipSub behaviour |
|---|---|
| Valid payment and supplier completion | One order, one payment ledger entry, one supplier fulfilment, one successful receipt |
| Duplicate payment webhook | Idempotent acknowledgement; no duplicate credit/order |
| Invalid payment signature | Reject event; no paid status |
| Amount, currency or reference mismatch | Quarantine/reject; no supplier request |
| Supplier initial processing | Keep order pending; no success receipt |
| Supplier completion webhook | Verify signature and reference; reconcile once; then issue receipt |
| Supplier failure/refund event | Record failure/refund; do not issue success receipt |
| Duplicate supplier webhook | Idempotent; no duplicate fulfilment or receipt |
| Supplier sandbox still-processing outcome | Keep pending and reconcile; do not invent success |
| Timeout after a supplier write | Query/reconcile using the same idempotency key; never blindly create a second purchase |
| Wrong customer or altered order snapshot | Reject; no payment or supplier operation |
| Expired/replayed customer confirmation | Reject; no new order |

Use only provider-documented sandbox test cases. Do not run live-money tests until adult account-holder approval, provider production approval, security review and explicit release sign-off are complete.

## WhipSub implementation blockers

- No Paystack account, approval, secret, webhook or settlement integration is configured.
- VTUAgent: authenticated read-only catalogue only; purchase, supplier webhook, refund and reconciliation integrations are not configured or verified.
- VTU.ng: no account approval, sandbox key, supplier secret, Agent Tier or webhook is configured.
- `payment-webhook` deliberately returns 503 until signed payment event handling is implemented.
- `create-order` deliberately returns 503 until payment and supplier integrations are approved and wired.
- `admin-update-order` deliberately returns 503 until audited server-side operations exist.
- Customer PIN/passkey cryptographic verification is not implemented; the local Edge Runtime compatibility gate remains unresolved.
- Payout bank-account encryption is not implemented; the legacy field still contains plaintext behind restricted database permissions.
- Production database migration, provider secrets, email delivery, legal review, reconciliation, manual device QA and adult owner provisioning remain incomplete.

## Release decision

**Do not enable checkout, wallet funding, supplier vending, receipts, payouts or withdrawals.** First complete adult-owned provider onboarding, sandbox integrations, compatible transaction authentication, signed/idempotent webhooks, ledger reconciliation, payout-data protection, production infrastructure review and end-to-end acceptance tests. Passing a sandbox test is not production approval.
