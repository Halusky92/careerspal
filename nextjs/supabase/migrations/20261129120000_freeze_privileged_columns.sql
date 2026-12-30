-- Stop a signed-in user from granting themselves admin, Premium, a paid
-- publish, or a Verified company through the public API.
-- Server writes use the service role and keep working.
-- Dashboard SQL has no user JWT and keeps working.
-- This does not change prices, plan names, or who the server is allowed to publish.

create or replace function public.request_is_trusted_writer()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(auth.role(), '') in ('', 'service_role');
$$;

create or replace function public.protect_profile_billing_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.request_is_trusted_writer() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.role := 'candidate';
    new.board_premium_until := null;
    new.stripe_customer_id := null;
    new.stripe_subscription_id := null;
    new.stripe_subscription_status := null;
    return new;
  end if;

  new.role := old.role;
  new.board_premium_until := old.board_premium_until;
  new.stripe_customer_id := old.stripe_customer_id;
  new.stripe_subscription_id := old.stripe_subscription_id;
  new.stripe_subscription_status := old.stripe_subscription_status;
  return new;
end;
$$;

create or replace function public.protect_job_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.request_is_trusted_writer() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status := 'draft';
    new.stripe_payment_status := null;
    new.stripe_session_id := null;
    new.plan_type := null;
    new.plan_price := null;
    new.plan_currency := null;
    new.is_featured := false;
    new.published_at := null;
    new.origin := null;
    new.views := 0;
    new.matches := 0;
    return new;
  end if;

  new.status := old.status;
  new.stripe_payment_status := old.stripe_payment_status;
  new.stripe_session_id := old.stripe_session_id;
  new.plan_type := old.plan_type;
  new.plan_price := old.plan_price;
  new.plan_currency := old.plan_currency;
  new.is_featured := old.is_featured;
  new.published_at := old.published_at;
  new.origin := old.origin;
  new.views := old.views;
  new.matches := old.matches;
  new.created_by := old.created_by;
  return new;
end;
$$;

create or replace function public.protect_company_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.request_is_trusted_writer() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.verified := false;
    return new;
  end if;

  new.verified := old.verified;
  new.created_by := old.created_by;
  return new;
end;
$$;

drop trigger if exists jobs_protect_privileged_columns on public.jobs;
create trigger jobs_protect_privileged_columns
before insert or update on public.jobs
for each row
execute function public.protect_job_privileged_columns();

drop trigger if exists companies_protect_privileged_columns on public.companies;
create trigger companies_protect_privileged_columns
before insert or update on public.companies
for each row
execute function public.protect_company_privileged_columns();

revoke insert (
  role,
  board_premium_until,
  stripe_customer_id,
  stripe_subscription_id,
  stripe_subscription_status
) on table public.profiles from anon, authenticated;

revoke update (role) on table public.profiles from anon, authenticated;

revoke insert, update (
  status,
  stripe_payment_status,
  stripe_session_id,
  plan_type,
  plan_price,
  plan_currency,
  is_featured,
  published_at,
  origin,
  views,
  matches
) on table public.jobs from anon, authenticated;

revoke insert, update (verified) on table public.companies from anon, authenticated;

-- Rollback, run only if this migration must be removed:
-- drop trigger if exists jobs_protect_privileged_columns on public.jobs;
-- drop trigger if exists companies_protect_privileged_columns on public.companies;
-- drop function if exists public.protect_job_privileged_columns();
-- drop function if exists public.protect_company_privileged_columns();
-- drop function if exists public.request_is_trusted_writer();
-- Then restore public.protect_profile_billing_columns from
-- 20261109000200_profiles_billing_guard.sql and grant the revoked column
-- privileges back to anon and authenticated.
