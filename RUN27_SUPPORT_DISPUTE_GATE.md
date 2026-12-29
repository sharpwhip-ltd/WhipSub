# Run 27 — support disputes and escalation gate

**Status: CUSTOMER REQUEST TRACKING ONLY. Staff replies and dispute resolution actions are not implemented.**

## Required controls
- Keep customer ticket reads scoped to the authenticated ticket owner through RLS.
- Validate request category, message length and submission limits; render user text as text, not executable markup.
- Do not accept card details, passwords, OTPs, API keys, bank details or full identity documents in support messages.
- Separate customer-submitted claims from verified payment, supplier and ledger evidence.
- Staff access must require an authorised role and verified MFA assurance level AAL2.
- Record staff decisions and status transitions in an audit trail; never let a support reply mark an order paid, fulfilled or refunded.
- Escalate provider mismatches for reconciliation without triggering automatic retry or duplicate supplier submission.

## Current evidence
Customer ticket submission/history is present; staff queue is read-only and staff replies are not implemented. Financial endpoints remain fail-closed.

**Release decision: support tracking does not authorise purchases, refunds, account changes or money movement.**
