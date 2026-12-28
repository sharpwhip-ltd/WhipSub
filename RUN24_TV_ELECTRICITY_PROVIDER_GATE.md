# Run 24 — TV and electricity provider integration

**Status: CUSTOMER INFORMATION ONLY; NO VERIFIED TV OR ELECTRICITY SUPPLIER INTEGRATION.**

## Service scope
- TV: provider and package catalogue, smartcard/IUC validation, exact package and price, renewal/upgrade rules, payment verification, supplier submission, authoritative activation status and reversal/reconciliation.
- Electricity: distribution-company coverage, meter-number validation, meter type (prepaid/postpaid), customer-name confirmation where supported, exact amount/fees, token or bill delivery, payment verification and authoritative supplier status.
- Customer details must be collected only after a provider and secure server-side flow are approved. Do not request meter or smartcard details in the current preview.

## Provider onboarding and implementation gates
- The adult business owner must verify provider eligibility, official API documentation, service-area coverage, supported discos/TV operators, test credentials, pricing, settlement, refund/reversal, support and data-protection terms.
- Do not invent provider IDs, meter-validation endpoints, package codes, prices, token formats or delivery guarantees.
- Use separate server-side adapters behind the common supplier contract. Validate provider, package, meter/smartcard format and amount against current authoritative catalogue data.
- Bind payment, supplier request, callback and final delivery to one immutable order and idempotency key.
- Electricity token disclosure must be limited to the verified customer/order after final supplier confirmation; redact tokens and account identifiers from logs and analytics.
- Test valid/invalid meter and smartcard inputs, wrong provider/package, stale price, duplicate requests, pending/timeout, forged callback, confirmed failure, reversal and customer isolation.

## Evidence and boundary
The customer catalogue currently labels TV and electricity as coming soon and explains that no details are collected. No provider is selected or approved in this run. These services remain unavailable until an authorised adult completes provider onboarding and the full sandbox and production checks pass.
