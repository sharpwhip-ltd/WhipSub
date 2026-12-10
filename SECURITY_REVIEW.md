# WhipSub security review

Last reviewed: 2026-12-09  
Scope: repository code and automated checks on the development branch. This is an engineering status note, not a penetration test, legal opinion, provider approval, or production security certification.

## Implemented safeguards

- The static frontend declares a Content Security Policy limited to same-origin resources, the Supabase JavaScript CDN, and the configured Supabase project for API/WebSocket connections.
- The policy blocks plugin/object content, restricts the document base URL and form destinations, and upgrades insecure requests.
- The frontend sets `strict-origin-when-cross-origin` as its referrer policy.
- GitHub Actions checks that the policy exists and rejects wildcard script sources and `unsafe-eval`.
- New-tab links are checked for opener isolation; the receipt WhatsApp link uses `noopener noreferrer`, and the receipt print window clears its opener.
- Receipt print markup HTML-escapes customer and supplier references before writing the printable document.
- Receipt and owner-dashboard money displays reject missing, non-integer, or unsafe kobo values instead of silently displaying zero or an invalid currency amount; receipt timestamps, daily report dates and monthly report periods use explicit unavailable labels when missing or malformed.
- Auth-state callbacks defer follow-up session queries until after the callback returns, avoiding re-entry into Supabase Auth during its event/lock handling; CI checks this source-level contract.
- Closing the customer authentication dialog clears password, confirmation-password and registration-name fields so dismissed forms do not retain those values in hidden inputs.
- The browser contains only the Supabase publishable key. Privileged database and provider credentials must remain server-side.
- Database migrations enforce row-level access for receipts, owner notifications, finance operations and financial records; local CI exercises these policies.
- Direct browser access to payout-account records is revoked. Only trusted server-side service-role code can access the bank-account table; this reduces exposure but does not encrypt the stored account-number field.
- Order creation and payment webhooks deliberately return HTTP 503 until approved provider integrations and trusted verification are implemented.

## Important limitations

- A CSP delivered through an HTML meta element cannot enforce every response-header directive. In particular, `frame-ancestors` must be delivered as an HTTP response header.
- The current CSP permits inline styles because the existing interface updates a small number of style properties at runtime. Do not add inline scripts or `unsafe-eval`.
- The Supabase JavaScript library is loaded from jsDelivr. Browser QA must confirm CDN availability and CSP compatibility; a future hardening pass may pin and self-host a reviewed library build.
- Production hosting must add and verify HTTP response headers, including HSTS, `X-Content-Type-Options: nosniff`, a restrictive `frame-ancestors` policy (or equivalent clickjacking protection), and a least-privilege `Permissions-Policy`.
- The payout-account schema still stores an encrypted-value-named field as text; actual authenticated encryption and managed key rotation are not implemented. Direct browser table access is disabled, and withdrawals remain blocked.
- Webhook signature verification, provider settlement reconciliation, bank verification, and live payment/payout flows are not active.

## Required before production

- [ ] Review the CSP in a real browser with developer tools; test sign-in, sign-out, password recovery, Supabase requests, receipt printing and WhatsApp sharing.
- [ ] Verify production HTTP response headers at the deployed origin.
- [ ] Run keyboard-only and screen-reader walkthroughs on mobile and desktop, including dismissing the authentication dialog after typing into each field.
- [ ] Verify missing, malformed and unusually large receipt/ledger values render as unavailable rather than misleading amounts or dates.
- [ ] Complete an independent security review of authentication, RLS, Edge Functions, secrets handling, audit logging and recovery procedures.
- [ ] Have the eligible adult account holder complete provider, identity, banking and legal/compliance approvals.
- [ ] Replace payout-account placeholder storage with authenticated encryption and managed key rotation.
- [ ] Implement provider signature verification and end-to-end sandbox tests before considering payment activation.

## Release boundary

Passing GitHub Actions demonstrates the checks encoded in this repository only. It does not prove that the production host, Supabase project, payment providers, supplier integrations, bank accounts, or operational procedures are secure or approved. Do not merge, deploy, collect funds, or enable withdrawals based solely on this review.

- Customer receipt actions use receipt-specific accessible labels; WhatsApp shares exclude customer and supplier references, encode share text, and open with `noopener noreferrer`. Printed receipt values are HTML-escaped.

- Public UI includes a keyboard skip link and visible focus indicators; reduced-motion preferences disable smooth scrolling and minimise motion effects, with a dedicated CI contract.


- CI checks that JavaScript DOM lookups resolve to existing unique HTML IDs and that every button declares an explicit type, reducing accidental form submissions.


- A dedicated CI contract checks the public browser configuration for HTTPS and a publishable Supabase key, rejects privileged credential/token patterns, and validates key CSP restrictions and explicit Supabase API/realtime origins.

- CI now asserts that the unconfigured order, payment-webhook and admin-order Edge Functions remain fail-closed; order creation requires POST and a valid user session, and placeholder endpoints cannot silently begin provider calls or database mutations.


- The PWA CI contract now verifies that every service-worker shell allowlist path is unique, relative, traversal-free and backed by a real public asset. Its simulation also checks that private same-origin requests are never cached and fail closed offline rather than receiving the public app shell. This remains automated simulation, not browser penetration testing.
