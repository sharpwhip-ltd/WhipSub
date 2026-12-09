-- Owner/finance reconciliation between accepted provider events and ledger journals.
-- This is an internal matching aid, not a live bank statement or provider balance.

create or replace view public.owner_financial_event_reconciliation
with (security_invoker = true)
as
select
  coalesce(e.provider, j.source_provider) as provider,
  coalesce(e.event_id, j.source_event_id) as provider_event_id,
  e.processing_status,
  e.received_at,
  e.completed_at as event_completed_at,
  j.id as journal_entry_id,
  j.idempotency_key,
  j.description as journal_description,
  j.posted_at as journal_posted_at,
  case
    when e.id is not null and j.id is not null then 'matched'
    when e.id is not null and j.id is null then 'event_without_journal'
    when e.id is null and j.id is not null then 'journal_without_event'
    else 'unknown'
  end as reconciliation_status
from public.provider_event_receipts e
full outer join public.financial_journal_entries j
  on j.source_provider = e.provider
 and j.source_event_id = e.event_id;

grant select on public.owner_financial_event_reconciliation to authenticated;

comment on view public.owner_financial_event_reconciliation is
  'Internal provider-event to ledger matching view. Does not establish bank settlement or withdrawable cash.';
