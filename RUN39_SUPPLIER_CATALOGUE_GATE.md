# Run 39 — supplier catalogue integrity gate

**Status: READ-ONLY CATALOGUE ACCEPTANCE; PURCHASES REMAIN DISABLED.**

## Acceptance requirements
- Treat supplier response as untrusted input; validate network, plan identifier, price, currency, availability and optional validity fields.
- Never fabricate validity, discount, stock or delivery guarantees when supplier data is absent.
- Display one consistent all-network catalogue with clearly labelled supplier prices and unavailable states.
- Record fetch time and distinguish stale, failed and empty responses.
- Reject malformed, duplicate or cross-network plan identifiers and avoid unsafe HTML rendering.
- Do not expose supplier credentials or internal provider errors to customers.
- Any future price change must be revalidated server-side at checkout; a displayed catalogue price is not a payment authorisation.

## Boundary
This run does not submit purchases, reserve plans, debit wallets or change supplier account settings.

**Release decision: READ-ONLY ONLY; PURCHASE ACCEPTANCE NOT APPROVED.**