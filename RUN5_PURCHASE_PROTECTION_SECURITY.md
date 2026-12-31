# RUN 5 — purchase protection and security

**Decision: PURCHASES REMAIN DISABLED — SECURITY DESIGN REVIEWED, CRYPTOGRAPHIC APPROVAL BLOCKED.**

## Scope completed in this run

- Reviewed the customer transaction-confirmation design and the current browser/Edge Function implementation.
- Confirmed that the website's existing confirmation dialog is generic UI confirmation only. It is not a transaction PIN, passkey, biometric, or cryptographic approval.
- Confirmed the browser does not implement WebAuthn credential assertions and does not store PIN or biometric material in local storage.
- Rechecked the order endpoint: authenticated requests still receive HTTP 503 `VENDING_NOT_CONFIGURED`; no order is inserted and no supplier is called.
- Rechecked the payment webhook: it remains HTTP 503 `WEBHOOK_NOT_CONFIGURED`; browser redirects or client flags cannot create payment evidence.
- Recorded the runtime compatibility blocker: the previously tested local Edge Runtime embeds Deno 2.1.4, below the documented minimum for the current SimpleWebAuthn server package; hosted runtime version is not confirmed.
- Defined the abuse controls and negative-test requirements that must be met before any purchase path is enabled.

## Required controls before any future checkout implementation

1. A maintained, supported Edge Runtime and pinned cryptographic dependencies must be verified with package provenance, lockfiles, and known-answer tests.
2. PIN verification must be server-side using a maintained password-hashing construction, with per-account and per-source throttling, escalating delays, safe recovery, and audit events. Never store plaintext PINs.
3. Passkeys must use a server-generated, short-lived, single-use challenge; enforce origin, RP ID, user verification, credential ownership, expiry and replay rejection. Browser-supplied `verified` flags are never trusted.
4. Confirmation must bind to the authenticated customer and the exact server-priced service, recipient, amount, currency and idempotency key. Any changed field invalidates the challenge.
5. Session safeguards must reject invalid/expired sessions, isolate each customer's records, clear sensitive UI state on sign-out/session loss, and require fresh step-up authentication for sensitive operations.
6. Rate limits must cover challenge creation, PIN attempts, passkey verification, order creation, recovery and support abuse. Limits must be enforced server-side, not only in the browser.
7. Order creation must consume a verified challenge atomically and idempotently. Payment verification and supplier fulfilment remain separate trusted server-side stages.

## Negative tests required

- Missing, invalid, expired, replayed or cross-user confirmation challenge.
- Modified service, recipient, amount, currency or idempotency key after confirmation.
- PIN brute-force / throttling / lockout / safe recovery cases.
- Invalid WebAuthn origin, RP ID, challenge, signature, credential owner or user-verification flag.
- Duplicate and concurrent order submissions.
- Unauthenticated, expired-session and cross-customer requests.
- Payment redirect without verified provider event; invalid, duplicate or replayed webhook.
- Supplier timeout, pending acknowledgement or unverified delivery.

## Boundary

This run adds no PIN/passkey implementation because the verified local runtime is not compatible with the current maintained WebAuthn dependency requirements and no approved cryptographic implementation has passed runtime known-answer tests. No custom cryptography or browser-trusted confirmation is permitted.

No production database migration, Supabase setting, provider account, secret, wallet, payment, supplier purchase, refund, payout or owner financial operation was changed. No live checkout is enabled. The order, payment and admin endpoints remain fail-closed. Run 5 is complete as a security review and regression gate, not as a claim that purchase authentication is production-ready.

**Release decision: NO CHECKOUT, NO CUSTOMER FUNDS, NO SUPPLIER PURCHASES, NO SUCCESS RECEIPTS, NO PAYOUTS.**
