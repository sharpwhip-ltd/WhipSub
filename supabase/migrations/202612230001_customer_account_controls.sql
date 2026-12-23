-- Customer account settings: users can inspect their own deletion request.
-- Actual deletion remains a separate reviewed server/admin operation.
drop policy if exists "customer reads own deletion requests" on public.account_deletion_requests;
create policy "customer reads own deletion requests"
  on public.account_deletion_requests for select to authenticated
  using (auth.uid() = user_id);

create unique index if not exists account_deletion_one_open_request_per_user
  on public.account_deletion_requests(user_id)
  where status in ('requested', 'reviewing');
