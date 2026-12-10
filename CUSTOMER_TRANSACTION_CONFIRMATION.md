# Customer purchase confirmation security requirement

**Status: REQUIRED DESIGN / NOT LIVE.** WhipSub currently has no customer checkout UI and the create-order Edge Function deliberately returns HTTP 503. This is an acceptance requirement for the first real checkout implementation, not a claim that PIN or biometric confirmation is already available.

## Required customer journey

1. Customer selects a service and enters the required recipient/service details.
2. Before payment/order submission, show a final review: service, network/provider, recipient, exact amount, fees, total, and cancellation/refund terms.
3. Customer confirms with **one enrolled transaction-authentication method**:
   - transaction PIN, verified server-side; or
   - device biometric/passkey using WebAuthn with user verification required. The website must never read, store, or transmit a fingerprint/face scan.
4. Only after successful step-up verification may the trusted server accept the order/payment intent. Approval must be bound to the exact order details (user, amount, currency, recipient, service and idempotency key), expire quickly, be single-use, and be protected against replay.
5. Show pending status while payment and supplier fulfilment are checked. Never call a pending order successful.
6. Create/show the customer receipt only after the payment provider's signed event is verified and the supplier's delivery is independently confirmed.

## Transaction PIN requirements

- PIN setup/change/verification only through authenticated server-side functions.
- Store only a modern password-hash verifier (Argon2id preferred, per-user salt and managed parameters); never store plaintext, reversible encryption, browser storage, analytics or logs.
- Enforce format, attempt throttling, progressive delay/temporary lock, safe recovery and audit events without recording the PIN.
- Verification must be part of the same trusted server transaction that consumes the one-time, order-bound confirmation. A standalone client-side PIN success flag is insufficient.
- Never send the PIN to a payment provider or supplier.

## Biometric / passkey requirements

- Use WebAuthn/passkeys; request userVerification: required and validate challenge, origin, RP ID, credential ownership, signature, expiry and replay/counter rules on the server.
- The authenticator performs the biometric check locally. WhipSub receives only WebAuthn assertion data, never biometric templates or sensor data.
- Provide transaction PIN as an alternative for devices/browsers without supported passkeys, subject to the same server-side order binding and throttling.
- A JavaScript boolean, device capability check, or browser prompt is not proof of biometric verification.

## Release gates

- Keep checkout, wallet funding, supplier fulfilment and withdrawals disabled until approved adult-owned provider accounts, secure server implementation, sandbox integration and end-to-end tests exist.
- Do not enable order creation merely because a PIN screen or biometric prompt has been added.
- Test wrong PIN, lockout, replay, expired challenge, altered amount/recipient, duplicate submit, abandoned payment, payment success with supplier failure, supplier success without verified payment, receipt forgery and cross-account access.
- Test Android Chrome and supported desktop browsers, including passkey-unavailable fallback and accessible keyboard flows.

## Current implementation status

- Customer receipt history and database receipt creation guard exist; receipts require verified payment and supplier delivery evidence.
- There is no customer checkout or transaction-confirmation flow yet.
- Order, payment-webhook and admin-order Edge Functions remain fail-closed HTTP 503 placeholders.
- Development CI checks that this requirement remains documented and checkout cannot be activated by a frontend-only PIN/biometric prompt.
