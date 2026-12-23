-- Bound customer support-ticket submissions and prevent customers from
-- setting staff-controlled workflow states during ticket creation.
-- Existing rows are not scanned; constraints apply to new/updated rows.

alter table public.support_tickets
  add constraint support_tickets_subject_length_check
  check (char_length(btrim(subject)) between 3 and 120) not valid;

alter table public.support_tickets
  add constraint support_tickets_message_length_check
  check (char_length(btrim(message)) between 10 and 4000) not valid;

alter policy "customer creates support tickets"
  on public.support_tickets
  with check (
    auth.uid() = user_id
    and status = 'open'
  );
