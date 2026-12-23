-- Referral code issuance and signup attribution.
-- Reward credit remains separately gated on a successful fulfilled order.

create table public.referral_codes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  code text not null unique check (code ~ '^[A-F0-9]{12}$'),
  created_at timestamptz not null default now()
);

create index referral_codes_code_idx on public.referral_codes(code);

alter table public.referral_codes enable row level security;
create policy "customers read their own referral code"
  on public.referral_codes for select to authenticated
  using (auth.uid() = user_id);

revoke all on public.referral_codes from public, anon, authenticated;
grant select on public.referral_codes to authenticated;

create or replace function public.get_or_create_my_referral_code()
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  current_user_id uuid := auth.uid();
  existing_code text;
  new_code text;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  select code into existing_code
  from public.referral_codes
  where user_id = current_user_id;

  if existing_code is not null then
    return existing_code;
  end if;

  loop
    new_code := upper(encode(extensions.gen_random_bytes(6), 'hex'));
    insert into public.referral_codes(user_id, code)
    values (current_user_id, new_code)
    on conflict do nothing
    returning code into existing_code;

    if existing_code is not null then
      return existing_code;
    end if;

    select code into existing_code
    from public.referral_codes
    where user_id = current_user_id;

    if existing_code is not null then
      return existing_code;
    end if;
  end loop;
end;
$$;

revoke all on function public.get_or_create_my_referral_code()
  from public, anon;
grant execute on function public.get_or_create_my_referral_code()
  to authenticated;

-- Attribute a signup only when the submitted code belongs to a different,
-- existing account. Invalid, missing, or self-referral codes never block signup.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  own_code text;
  submitted_code text;
  referrer_id uuid;
begin
  insert into public.profiles(id, full_name)
  values (new.id, new.raw_user_meta_data->>'full_name');

  insert into public.wallets(user_id) values (new.id);

  loop
    own_code := upper(encode(extensions.gen_random_bytes(6), 'hex'));
    insert into public.referral_codes(user_id, code)
    values (new.id, own_code)
    on conflict do nothing;
    exit when exists (select 1 from public.referral_codes where user_id = new.id);
  end loop;

  submitted_code := upper(trim(coalesce(new.raw_user_meta_data->>'referral_code', '')));
  if submitted_code ~ '^[A-F0-9]{12}$' then
    select user_id into referrer_id
    from public.referral_codes
    where code = submitted_code;

    if referrer_id is not null and referrer_id <> new.id then
      insert into public.referral_rewards(referrer_user_id, referred_user_id)
      values (referrer_id, new.id)
      on conflict (referred_user_id) do nothing;
    end if;
  end if;

  return new;
end;
$$;

comment on table public.referral_codes is
  'Private customer referral codes. Each customer can read only their own code.';
comment on function public.get_or_create_my_referral_code() is
  'Returns the authenticated customer’s referral code, creating it once if needed.';
