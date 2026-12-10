-- Harden the receipt trigger against objects shadowing trusted built-ins.
-- This is a forward-only change; do not rewrite the original receipt migration.
alter function public.validate_customer_receipt_order()
  set search_path = pg_catalog, public;
