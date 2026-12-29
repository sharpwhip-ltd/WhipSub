# Run 40 — operational handover and release governance gate

**Status: HANDOVER CHECKLIST ONLY; NO PRODUCTION SIGN-OFF.**

## Required handover pack
- Named adult legal/business owner and authorised technical operator.
- Inventory of production services, data flows, providers, domains, secrets and privileged roles without disclosing secret values.
- Current migration/schema inventory, backup/restore evidence and rollback procedure.
- Provider approval evidence, sandbox test results and documented service limitations.
- Security review, incident contacts, monitoring tests, support escalation and customer communication templates.
- Reconciliation, refund, privacy and record-retention procedures.
- Release checklist with evidence links, reviewer identity, date, decision and rollback trigger.

## Boundary
This checklist does not provision production access, approve providers, change secrets, enable money movement or constitute release authorisation.

## Release governance
- Every financial capability remains disabled until its own acceptance evidence is complete.
- A website deployment or passing CI is not a payment, supplier, refund or payout approval.
- Changes to production Supabase, provider settings, secrets, payouts or money movement require the adult account holder and authorised operator.

**Release decision: NO-GO FOR LIVE FINANCIAL OPERATIONS.**