-- Enforce the actual event-time ordering of payment verification and
-- supplier delivery. The original guard checked only that payment existed.
create or replace function public.require_verified_order_success()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'UPDATE' then
    if old.payment_provider is not null and (
      new.payment_provider is distinct from old.payment_provider
      or new.payment_provider_reference is distinct from old.payment_provider_reference
      or new.payment_verified_at is distinct from old.payment_verified_at
    ) then
      raise exception 'Verified payment evidence is immutable';
    end if;
    if old.supplier_provider is not null and (
      new.supplier_provider is distinct from old.supplier_provider
      or new.supplier_reference is distinct from old.supplier_reference
      or new.supplier_delivered_at is distinct from old.supplier_delivered_at
    ) then
      raise exception 'Confirmed supplier delivery evidence is immutable';
    end if;
  end if;

  if new.supplier_delivered_at is not null and new.payment_verified_at is null then
    raise exception 'Supplier delivery cannot be recorded before payment verification';
  end if;

  if new.supplier_delivered_at is not null
     and new.payment_verified_at is not null
     and new.supplier_delivered_at < new.payment_verified_at then
    raise exception 'Supplier delivery timestamp cannot precede payment verification';
  end if;

  if new.status = 'successful' then
    if new.payment_provider is null
       or length(trim(new.payment_provider)) = 0
       or new.payment_provider_reference is null
       or length(trim(new.payment_provider_reference)) = 0
       or new.payment_verified_at is null then
      raise exception 'Successful orders require verified payment evidence';
    end if;

    if new.supplier_provider is null
       or length(trim(new.supplier_provider)) = 0
       or new.supplier_reference is null
       or length(trim(new.supplier_reference)) = 0
       or new.supplier_delivered_at is null then
      raise exception 'Successful orders require confirmed supplier delivery evidence';
    end if;
  end if;
  return new;
end;
$$;
