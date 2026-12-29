# Run 29 — owner financial reconciliation gate

**Status: READ-ONLY RECONCILIATION DESIGN. No withdrawal authorisation or live bank balance is provided.**

## Required controls
- Restrict financial summaries and reconciliation records to authorised owner/finance roles with verified MFA assurance level AAL2.
- Match provider event IDs to journal entries using immutable provider references and idempotency keys.
- Surface unmatched events, unmatched journals, duplicate references and amount/currency mismatches as exceptions.
- Require independent review and documented resolution; never silently repair or discard mismatches.
- Distinguish provider acknowledgement, provider settlement, posted ledger value, restricted reserves, supplier obligations and actual bank balance.
- Never use an estimated available-cash view as sole authority for a payout.
- Keep bank account identifiers masked and inaccessible to browser roles until approved encryption and key management are implemented.

## Current evidence
The reconciliation view is documented as an internal matching aid only. Payout-account access is revoked from browser roles and the encryption plan remains design-only.

**Release decision: reconciliation is not proof of withdrawable cash; withdrawals remain disabled.**
