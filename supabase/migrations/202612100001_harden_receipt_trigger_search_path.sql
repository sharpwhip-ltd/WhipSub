-- Harden SECURITY DEFINER functions against objects shadowing trusted built-ins.
-- This is a forward-only change; do not rewrite the original core or receipt migrations.
alter function public.handle_new_user()
  set search_path = pg_catalog, public;

alter function public.validate_customer_receipt_order()
  set search_path = pg_catalog, public;
