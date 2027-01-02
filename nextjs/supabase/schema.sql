-- Supabase schema for CareersPal job board

create extension if not exists "pgcrypto";
create extension if not exists pg_trgm;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.slugify(value text)
returns text
language sql
immutable
as $$
  select trim(both '-' from regexp_replace(lower(coalesce(value, '')), '[^a-z0-9]+', '-', 'g'));
$$;

-- Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null default 'candidate' check (role in ('candidate', 'employer', 'admin')),
  full_name text,
  avatar_url text,
  headline text,
  bio text,
  hobbies text,
  is_onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

alter table public.profiles add column if not exists headline text;
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists hobbies text;
alter table public.profiles add column if not exists profile_visibility text not null default 'private';
alter table public.profiles add column if not exists profile_share_token text;
alter table public.profiles add column if not exists compass_answers text;
alter table public.profiles add column if not exists bell_seen text;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_employer()
returns boolean
language sql
stable
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'employer'
  );
$$;

create or replace function public.is_candidate()
returns boolean
language sql
stable
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'candidate'
  );
$$;

alter table public.profiles enable row level security;

create policy "profiles_select_own"
on public.profiles for select
using (id = auth.uid() or public.is_admin());

create policy "profiles_insert_own"
on public.profiles for insert
with check (id = auth.uid());

create policy "profiles_update_own"
on public.profiles for update
using (id = auth.uid() or public.is_admin());

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
as $$
begin
  insert into public.profiles (id, email, role, is_onboarded)
  values (new.id, new.email, 'candidate', false)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Companies
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique,
  website text,
  description text,
  long_description text,
  logo_url text,
  location text,
  employee_count text,
  verified boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists companies_name_unique on public.companies (name);

create trigger companies_set_updated_at
before update on public.companies
for each row execute function public.set_updated_at();

create or replace function public.set_company_slug()
returns trigger
language plpgsql
as $$
begin
  if new.slug is null or new.slug = '' then
    new.slug = public.slugify(new.name);
  end if;
  return new;
end;
$$;

drop trigger if exists companies_set_slug on public.companies;
create trigger companies_set_slug
before insert or update on public.companies
for each row execute function public.set_company_slug();

alter table public.companies enable row level security;

create policy "companies_select_all"
on public.companies for select
using (true);

create policy "companies_insert_employer"
on public.companies for insert
with check ((public.is_employer() and created_by = auth.uid()) or public.is_admin());

create policy "companies_update_owner"
on public.companies for update
using (created_by = auth.uid() or public.is_admin())
with check (created_by = auth.uid() or public.is_admin());

create policy "companies_delete_owner"
on public.companies for delete
using (created_by = auth.uid() or public.is_admin());

-- Jobs
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete set null,
  title text not null,
  slug text unique,
  description text not null,
  location text,
  remote_policy text,
  type text check (type in ('Full-time', 'Part-time', 'Contract', 'Freelance', 'Internship', 'Temporary')),
  salary text,
  salary_min int,
  salary_max int,
  salary_currency text default 'USD',
  posted_at_text text,
  timestamp bigint,
  category text,
  apply_url text,
  company_description text,
  company_website text,
  logo_url text,
  tags jsonb,
  tools jsonb,
  benefits jsonb,
  keywords text,
  match_score int,
  is_featured boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published', 'paused', 'private', 'invite_only', 'pending_review', 'closed', 'archived', 'rejected')),
  plan_type text check (plan_type in ('Standard', 'Featured Pro', 'Elite Managed')),
  plan_price int,
  plan_currency text default 'USD',
  views int not null default 0,
  matches int not null default 0,
  stripe_session_id text,
  stripe_payment_status text,
  created_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz,
  unpublished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jobs_company_id_idx on public.jobs (company_id);
create index if not exists jobs_status_idx on public.jobs (status);
create index if not exists jobs_created_by_idx on public.jobs (created_by);
create index if not exists jobs_published_at_idx on public.jobs (published_at);
create index if not exists jobs_unpublished_at_idx on public.jobs (unpublished_at);
create index if not exists jobs_category_idx on public.jobs (category);
create index if not exists jobs_plan_type_idx on public.jobs (plan_type);
create index if not exists jobs_type_idx on public.jobs (type);
create index if not exists jobs_location_idx on public.jobs (location);
create index if not exists jobs_description_trgm_idx
  on public.jobs using gin (description gin_trgm_ops);

create or replace function public.set_jobs_updated_at()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE'
     and (to_jsonb(new) - 'updated_at' - 'views' - 'matches' - 'last_seen_at')
       = (to_jsonb(old) - 'updated_at' - 'views' - 'matches' - 'last_seen_at')
  then
    new.updated_at = old.updated_at;
    return new;
  end if;
  new.updated_at = now();
  return new;
end;
$$;

create trigger jobs_set_updated_at
before update on public.jobs
for each row execute function public.set_jobs_updated_at();

create or replace function public.set_job_slug()
returns trigger
language plpgsql
as $$
begin
  if new.slug is null or new.slug = '' then
    new.slug = public.slugify(new.title) || '-' || substring(new.id::text from 1 for 8);
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_set_slug on public.jobs;
create trigger jobs_set_slug
before insert or update on public.jobs
for each row execute function public.set_job_slug();

alter table public.jobs enable row level security;

create policy "jobs_select_published"
on public.jobs for select
using (status = 'published' or created_by = auth.uid() or public.is_admin());

create policy "jobs_insert_employer"
on public.jobs for insert
with check ((public.is_employer() and created_by = auth.uid()) or public.is_admin());

create policy "jobs_update_owner"
on public.jobs for update
using (created_by = auth.uid() or public.is_admin())
with check (created_by = auth.uid() or public.is_admin());

create policy "jobs_delete_owner"
on public.jobs for delete
using (created_by = auth.uid() or public.is_admin());

-- Table-level SELECT would expose apply_url, Stripe ids, and created_by.
-- Keep those columns on the service role. Public pages read through the server.
revoke select on table public.jobs from public, anon, authenticated;

do $$
declare
  public_columns text;
begin
  select string_agg(format('%I', column_name), ', ' order by ordinal_position)
    into public_columns
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'jobs'
    and column_name not in (
      'apply_url',
      'stripe_session_id',
      'stripe_payment_status',
      'created_by'
    );

  if public_columns is null then
    raise exception 'jobs has no public columns to grant';
  end if;

  execute format(
    'grant select (%s) on table public.jobs to anon, authenticated',
    public_columns
  );
end $$;

-- Tags
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text unique
);

alter table public.tags enable row level security;

create policy "tags_select_all"
on public.tags for select
using (true);

create policy "tags_insert_admin"
on public.tags for insert
with check (public.is_admin());

-- Job tags
create table if not exists public.job_tags (
  job_id uuid references public.jobs(id) on delete cascade,
  tag_id uuid references public.tags(id) on delete cascade,
  primary key (job_id, tag_id)
);

alter table public.job_tags enable row level security;

create policy "job_tags_select_all"
on public.job_tags for select
using (true);

create policy "job_tags_write_owner"
on public.job_tags for insert
with check (
  exists (
    select 1 from public.jobs j
    where j.id = job_id and (j.created_by = auth.uid() or public.is_admin())
  )
);

create policy "job_tags_delete_owner"
on public.job_tags for delete
using (
  exists (
    select 1 from public.jobs j
    where j.id = job_id and (j.created_by = auth.uid() or public.is_admin())
  )
);

-- Saved jobs
create table if not exists public.saved_jobs (
  user_id uuid references public.profiles(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

alter table public.saved_jobs enable row level security;

create policy "saved_jobs_select_own"
on public.saved_jobs for select
using (user_id = auth.uid() or public.is_admin());

create policy "saved_jobs_insert_own"
on public.saved_jobs for insert
with check (user_id = auth.uid());

create policy "saved_jobs_delete_own"
on public.saved_jobs for delete
using (user_id = auth.uid() or public.is_admin());

-- Saved companies. A heart on a company card. Alerts stay on the existing Tuesday / Premium cadence.
create table if not exists public.saved_companies (
  user_id uuid references public.profiles(id) on delete cascade,
  company_slug text not null,
  created_at timestamptz not null default now(),
  last_notified_at timestamptz,
  primary key (user_id, company_slug)
);

alter table public.saved_companies enable row level security;

create policy "saved_companies_select_own"
on public.saved_companies for select
using (user_id = auth.uid() or public.is_admin());

create policy "saved_companies_insert_own"
on public.saved_companies for insert
with check (user_id = auth.uid());

create policy "saved_companies_delete_own"
on public.saved_companies for delete
using (user_id = auth.uid() or public.is_admin());

-- Search tabs on /jobs. extra stays null until Premium adds that tab.
create table if not exists public.search_tabs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  blank jsonb not null default '{}'::jsonb,
  compass jsonb not null default '{}'::jsonb,
  extra jsonb,
  updated_at timestamptz not null default now()
);

alter table public.search_tabs enable row level security;

create policy "search_tabs_select_own"
on public.search_tabs for select
using (user_id = auth.uid() or public.is_admin());

create policy "search_tabs_insert_own"
on public.search_tabs for insert
with check (user_id = auth.uid());

create policy "search_tabs_update_own"
on public.search_tabs for update
using (user_id = auth.uid() or public.is_admin());

-- Applications
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.jobs(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  status text not null default 'applied' check (status in ('applied', 'screening', 'interview', 'offer', 'hired', 'rejected', 'withdrawn')),
  cover_letter text,
  resume_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists applications_job_id_idx on public.applications (job_id);

create trigger applications_set_updated_at
before update on public.applications
for each row execute function public.set_updated_at();

alter table public.applications enable row level security;

create policy "applications_select_own_or_employer"
on public.applications for select
using (
  user_id = auth.uid()
  or exists (
    select 1 from public.jobs j
    where j.id = job_id and (j.created_by = auth.uid() or public.is_admin())
  )
);

create policy "applications_insert_own"
on public.applications for insert
to authenticated
with check (user_id = auth.uid());

create policy "applications_update_employer"
on public.applications for update
using (
  exists (
    select 1 from public.jobs j
    where j.id = job_id and (j.created_by = auth.uid() or public.is_admin())
  )
);

create or replace function public.applications_lock_user_id()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and new.user_id is distinct from old.user_id
     and coalesce(auth.role(), '') not in ('', 'service_role') then
    raise exception 'application user_id cannot be changed'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists applications_lock_user_id on public.applications;

create trigger applications_lock_user_id
before update on public.applications
for each row
execute function public.applications_lock_user_id();

-- Guest email alerts (no account). `preference` stores JSON: categories, minSalary, region, token, lastSentAt, confirmed.
create table if not exists public.subscribers (
  email text primary key,
  preference text,
  created_at timestamptz not null default now()
);

alter table public.subscribers enable row level security;

-- Alerts / saved searches
create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  query text not null,
  location text,
  created_at timestamptz not null default now(),
  last_run_at timestamptz
);

create index if not exists alerts_user_id_idx on public.alerts (user_id);

alter table public.alerts enable row level security;

create policy "alerts_select_own"
on public.alerts for select
using (user_id = auth.uid() or public.is_admin());

create policy "alerts_insert_own"
on public.alerts for insert
with check (user_id = auth.uid());

create policy "alerts_delete_own"
on public.alerts for delete
using (user_id = auth.uid() or public.is_admin());

-- Files
create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  name text not null,
  url text not null,
  mime_type text,
  size int,
  created_at timestamptz not null default now()
);

create index if not exists files_user_id_idx on public.files (user_id);

alter table public.files enable row level security;

alter table public.files
drop constraint if exists files_url_account_upload;

alter table public.files
add constraint files_url_account_upload check (
  length(url) <= 12582912
  and mime_type in (
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  )
  and position('<' in url) = 0
  and url !~ '[[:space:]]'
  and (
    (
      mime_type = 'application/pdf'
      and (
        left(url, length('data:application/pdf;base64,')) = 'data:application/pdf;base64,'
        or left(url, length('data:;base64,')) = 'data:;base64,'
      )
      and substring(url from position(',' in url) + 1) like 'JVBERi0%'
    )
    or (
      mime_type = 'application/msword'
      and left(url, length('data:application/msword;base64,')) = 'data:application/msword;base64,'
      and substring(url from position(',' in url) + 1) like '0M8R4KGx%'
    )
    or (
      mime_type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      and left(url, length('data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,'))
        = 'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,'
      and substring(url from position(',' in url) + 1) like 'UEsDB%'
    )
  )
  and substring(url from position(',' in url) + 1) ~ '^[A-Za-z0-9+/]+=*$'
);

create policy "files_select_own"
on public.files for select
using (user_id = auth.uid() or public.is_admin());

create policy "files_insert_own"
on public.files for insert
to authenticated
with check (user_id = auth.uid());

create policy "files_delete_own"
on public.files for delete
using (user_id = auth.uid() or public.is_admin());

-- Job views
create table if not exists public.job_views (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.jobs(id) on delete cascade,
  viewer_id uuid references public.profiles(id) on delete set null,
  ip_hash text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists job_views_job_id_idx on public.job_views (job_id);
create unique index if not exists job_views_job_viewer_uidx
  on public.job_views (job_id, viewer_id)
  where viewer_id is not null;
create unique index if not exists job_views_job_fingerprint_uidx
  on public.job_views (job_id, ip_hash)
  where viewer_id is null and ip_hash is not null;

alter table public.job_views enable row level security;

create policy "job_views_insert_any"
on public.job_views for insert
with check (true);

create policy "job_views_select_employer"
on public.job_views for select
using (
  public.is_admin()
  or exists (
    select 1 from public.jobs j
    where j.id = job_id and j.created_by = auth.uid()
  )
);

-- Job matches
create table if not exists public.job_matches (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.jobs(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  score int,
  created_at timestamptz not null default now()
);

create index if not exists job_matches_job_id_idx on public.job_matches (job_id);

alter table public.job_matches enable row level security;

create policy "job_matches_insert_any"
on public.job_matches for insert
with check (true);

create policy "job_matches_select_employer"
on public.job_matches for select
using (
  public.is_admin()
  or exists (
    select 1 from public.jobs j
    where j.id = job_id and j.created_by = auth.uid()
  )
);

-- Audit logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  job_id uuid references public.jobs(id) on delete set null,
  action text not null,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_job_id_idx on public.audit_logs (job_id);
create index if not exists audit_logs_action_created_idx on public.audit_logs (action, created_at);

-- First-party visitor ledger. Hashed key only.
create table if not exists public.site_visitors (
  visitor_key text primary key,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  first_source text,
  first_country text
);
create index if not exists site_visitors_first_seen_idx on public.site_visitors (first_seen_at);
create index if not exists site_visitors_last_seen_idx on public.site_visitors (last_seen_at);
alter table public.site_visitors enable row level security;

alter table public.audit_logs enable row level security;

create policy "audit_logs_select_admin"
on public.audit_logs for select
using (public.is_admin());

create policy "audit_logs_insert_admin"
on public.audit_logs for insert
with check (public.is_admin());

-- Payments
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  job_id uuid references public.jobs(id) on delete set null,
  provider text not null,
  provider_id text,
  amount_cents int not null,
  currency text not null default 'USD',
  status text not null,
  created_at timestamptz not null default now()
);

create index if not exists payments_user_id_idx on public.payments (user_id);

alter table public.payments enable row level security;

create policy "payments_select_own"
on public.payments for select
using (user_id = auth.uid() or public.is_admin());

create policy "payments_insert_admin"
on public.payments for insert
with check (public.is_admin());

create policy "payments_update_admin"
on public.payments for update
using (public.is_admin())
with check (public.is_admin());

create policy "payments_delete_admin"
on public.payments for delete
using (public.is_admin());

-- =========================================================
-- Sourcing: source registry foundation (official sources only)
-- =========================================================

-- Company allowed domains (safe allowlist of registrable domains only)
create table if not exists public.company_allowed_domains (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  registrable_domain text not null,
  status text not null default 'approved' check (status in ('approved', 'pending', 'rejected')),
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, registrable_domain)
);

create trigger company_allowed_domains_set_updated_at
before update on public.company_allowed_domains
for each row execute function public.set_updated_at();

alter table public.company_allowed_domains enable row level security;

create policy "company_allowed_domains_select_admin"
on public.company_allowed_domains for select
using (public.is_admin());

create policy "company_allowed_domains_write_admin"
on public.company_allowed_domains for insert
with check (public.is_admin());

create policy "company_allowed_domains_update_admin"
on public.company_allowed_domains for update
using (public.is_admin())
with check (public.is_admin());

create policy "company_allowed_domains_delete_admin"
on public.company_allowed_domains for delete
using (public.is_admin());

-- Source registry
create table if not exists public.sourcing_sources (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete set null,
  display_name text,
  base_url text not null,
  normalized_url text not null,
  source_type text not null default 'unknown'
    check (source_type in ('greenhouse', 'lever', 'ashby', 'smartrecruiters', 'workable', 'direct_custom', 'unknown')),
  validation_state text not null default 'allowed_needs_review'
    check (validation_state in ('allowed', 'allowed_needs_review', 'denied', 'hold')),
  validation_confidence text
    check (validation_confidence in ('high', 'medium', 'low', 'unknown')),
  validator_output jsonb,
  ats_detection_output jsonb,
  ats_identifier text,
  enabled boolean not null default false,
  last_validated_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  approval_decision text
    check (approval_decision in ('approved_as_official_source', 'approved_as_official_ats', 'approved_as_direct_custom', 'rejected_third_party', 'held')),
  approval_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sourcing_sources_company_id_idx on public.sourcing_sources (company_id);
create index if not exists sourcing_sources_source_type_idx on public.sourcing_sources (source_type);
create index if not exists sourcing_sources_validation_state_idx on public.sourcing_sources (validation_state);
create index if not exists sourcing_sources_enabled_idx on public.sourcing_sources (enabled);

create trigger sourcing_sources_set_updated_at
before update on public.sourcing_sources
for each row execute function public.set_updated_at();

alter table public.sourcing_sources enable row level security;

create policy "sourcing_sources_select_admin"
on public.sourcing_sources for select
using (public.is_admin());

create policy "sourcing_sources_write_admin"
on public.sourcing_sources for insert
with check (public.is_admin());

create policy "sourcing_sources_update_admin"
on public.sourcing_sources for update
using (public.is_admin())
with check (public.is_admin());

create policy "sourcing_sources_delete_admin"
on public.sourcing_sources for delete
using (public.is_admin());

-- Manual review queue for sources
create table if not exists public.sourcing_source_reviews (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sourcing_sources(id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'approved', 'rejected', 'held')),
  decision text check (decision in ('approve_as_official_source', 'approve_as_official_ats', 'approve_as_direct_custom', 'reject_third_party', 'hold')),
  decision_reason_codes jsonb,
  notes text,
  evidence_snapshot jsonb,
  reviewer_id uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sourcing_source_reviews_status_idx on public.sourcing_source_reviews (status);
create index if not exists sourcing_source_reviews_source_id_idx on public.sourcing_source_reviews (source_id);

create trigger sourcing_source_reviews_set_updated_at
before update on public.sourcing_source_reviews
for each row execute function public.set_updated_at();

alter table public.sourcing_source_reviews enable row level security;

create policy "sourcing_source_reviews_select_admin"
on public.sourcing_source_reviews for select
using (public.is_admin());

create policy "sourcing_source_reviews_write_admin"
on public.sourcing_source_reviews for insert
with check (public.is_admin());

create policy "sourcing_source_reviews_update_admin"
on public.sourcing_source_reviews for update
using (public.is_admin())
with check (public.is_admin());

create policy "sourcing_source_reviews_delete_admin"
on public.sourcing_source_reviews for delete
using (public.is_admin());

-- Source runs (for later fetchers/connectors)
create table if not exists public.sourcing_source_runs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sourcing_sources(id) on delete cascade,
  status text not null check (status in ('success', 'partial', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  fetched_count int not null default 0,
  new_raw_count int not null default 0,
  new_candidates_count int not null default 0,
  error_summary text,
  http_summary jsonb,
  created_at timestamptz not null default now()
);

create index if not exists sourcing_source_runs_source_id_idx on public.sourcing_source_runs (source_id);
create index if not exists sourcing_source_runs_started_at_idx on public.sourcing_source_runs (started_at);

alter table public.sourcing_source_runs enable row level security;

create policy "sourcing_source_runs_select_admin"
on public.sourcing_source_runs for select
using (public.is_admin());

create policy "sourcing_source_runs_write_admin"
on public.sourcing_source_runs for insert
with check (public.is_admin());

create policy "sourcing_source_runs_update_admin"
on public.sourcing_source_runs for update
using (public.is_admin())
with check (public.is_admin());

create policy "sourcing_source_runs_delete_admin"
on public.sourcing_source_runs for delete
using (public.is_admin());

-- Extend run logging for clearer reporting (idempotent in existing DBs).
alter table public.sourcing_source_runs
  add column if not exists inserted_count int not null default 0;
alter table public.sourcing_source_runs
  add column if not exists skipped_count int not null default 0;

-- Raw sourced jobs (ingestion layer) — Greenhouse first, later other ATS.
create table if not exists public.sourcing_sourced_jobs_raw (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sourcing_sources(id) on delete cascade,
  source_run_id uuid references public.sourcing_source_runs(id) on delete set null,
  source_type text not null,
  source_url text not null,
  external_job_id text not null,
  job_url text,
  title text,
  raw_payload jsonb not null,
  payload_hash text,
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (source_id, external_job_id)
);

create index if not exists sourcing_sourced_jobs_raw_source_id_idx on public.sourcing_sourced_jobs_raw (source_id);
create index if not exists sourcing_sourced_jobs_raw_source_run_id_idx on public.sourcing_sourced_jobs_raw (source_run_id);
create index if not exists sourcing_sourced_jobs_raw_fetched_at_idx on public.sourcing_sourced_jobs_raw (fetched_at);

alter table public.sourcing_sourced_jobs_raw enable row level security;

create policy "sourcing_sourced_jobs_raw_select_admin"
on public.sourcing_sourced_jobs_raw for select
using (public.is_admin());

create policy "sourcing_sourced_jobs_raw_write_admin"
on public.sourcing_sourced_jobs_raw for insert
with check (public.is_admin());

create policy "sourcing_sourced_jobs_raw_update_admin"
on public.sourcing_sourced_jobs_raw for update
using (public.is_admin())
with check (public.is_admin());

create policy "sourcing_sourced_jobs_raw_delete_admin"
on public.sourcing_sourced_jobs_raw for delete
using (public.is_admin());

-- Normalized sourced job candidates (draft layer before scoring/dedupe/publish)
create table if not exists public.sourcing_sourced_job_candidates (
  id uuid primary key default gen_random_uuid(),
  raw_job_id uuid not null references public.sourcing_sourced_jobs_raw(id) on delete cascade,
  source_id uuid not null references public.sourcing_sources(id) on delete cascade,
  source_run_id uuid references public.sourcing_source_runs(id) on delete set null,
  source_type text not null,
  source_url text not null,
  external_job_id text not null,
  job_url text,
  apply_url text,
  title text,
  company_name text,
  location_text text,
  remote_policy text,
  posted_at timestamptz,
  description_raw text,
  description_clean text,
  salary_text_raw text,
  salary_amount_min int,
  salary_amount_max int,
  salary_currency text,
  salary_period text check (salary_period in ('year', 'month', 'day', 'hour')),
  salary_present boolean not null default false,
  salary_confidence text check (salary_confidence in ('high', 'medium', 'low', 'unknown')),
  salary_detected_from text check (salary_detected_from in ('ats_structured', 'official_json', 'text_comp_section', 'text_body', 'metadata', 'unknown')),
  payload_hash text,
  provenance jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (raw_job_id)
);

create index if not exists sourcing_sourced_job_candidates_source_id_idx on public.sourcing_sourced_job_candidates (source_id);
create index if not exists sourcing_sourced_job_candidates_source_run_id_idx on public.sourcing_sourced_job_candidates (source_run_id);
create index if not exists sourcing_sourced_job_candidates_created_at_idx on public.sourcing_sourced_job_candidates (created_at);

create trigger sourcing_sourced_job_candidates_set_updated_at
before update on public.sourcing_sourced_job_candidates
for each row execute function public.set_updated_at();

alter table public.sourcing_sourced_job_candidates enable row level security;

create policy "sourcing_sourced_job_candidates_select_admin"
on public.sourcing_sourced_job_candidates for select
using (public.is_admin());

create policy "sourcing_sourced_job_candidates_write_admin"
on public.sourcing_sourced_job_candidates for insert
with check (public.is_admin());

create policy "sourcing_sourced_job_candidates_update_admin"
on public.sourcing_sourced_job_candidates for update
using (public.is_admin())
with check (public.is_admin());

create policy "sourcing_sourced_job_candidates_delete_admin"
on public.sourcing_sourced_job_candidates for delete
using (public.is_admin());

-- Auto-publish tracking (conservative; no manual review removal)
alter table public.sourcing_sourced_job_candidates
  add column if not exists published_job_id uuid references public.jobs(id) on delete set null;
alter table public.sourcing_sourced_job_candidates
  add column if not exists published_at timestamptz;
alter table public.sourcing_sourced_job_candidates
  add column if not exists publish_status text not null default 'not_published'
    check (publish_status in ('not_published', 'auto_published', 'skipped_duplicate', 'skipped_not_eligible', 'failed'));
alter table public.sourcing_sourced_job_candidates
  add column if not exists publish_notes text;
alter table public.sourcing_sourced_job_candidates
  add column if not exists qualification_rules_id text;

create index if not exists sourcing_sourced_job_candidates_publish_status_idx
  on public.sourcing_sourced_job_candidates (publish_status);

-- Scoring results (explainable)
create table if not exists public.sourcing_candidate_scores (
  candidate_id uuid primary key references public.sourcing_sourced_job_candidates(id) on delete cascade,
  model_version text not null default 'v1',
  score_total int not null default 0,
  score_breakdown jsonb not null default '{}'::jsonb,
  reason_codes jsonb not null default '[]'::jsonb,
  computed_at timestamptz not null default now()
);

alter table public.sourcing_candidate_scores enable row level security;

create policy "sourcing_candidate_scores_select_admin"
on public.sourcing_candidate_scores for select
using (public.is_admin());

create policy "sourcing_candidate_scores_write_admin"
on public.sourcing_candidate_scores for insert
with check (public.is_admin());

create policy "sourcing_candidate_scores_update_admin"
on public.sourcing_candidate_scores for update
using (public.is_admin())
with check (public.is_admin());

create policy "sourcing_candidate_scores_delete_admin"
on public.sourcing_candidate_scores for delete
using (public.is_admin());

-- Deduplication results (conservative)
create table if not exists public.sourcing_candidate_dedupes (
  candidate_id uuid primary key references public.sourcing_sourced_job_candidates(id) on delete cascade,
  confidence text not null default 'none' check (confidence in ('none', 'possible', 'high')),
  duplicate_of_candidate_id uuid references public.sourcing_sourced_job_candidates(id) on delete set null,
  duplicate_of_job_id uuid references public.jobs(id) on delete set null,
  signals jsonb not null default '{}'::jsonb,
  computed_at timestamptz not null default now()
);

alter table public.sourcing_candidate_dedupes enable row level security;

create policy "sourcing_candidate_dedupes_select_admin"
on public.sourcing_candidate_dedupes for select
using (public.is_admin());

create policy "sourcing_candidate_dedupes_write_admin"
on public.sourcing_candidate_dedupes for insert
with check (public.is_admin());

create policy "sourcing_candidate_dedupes_update_admin"
on public.sourcing_candidate_dedupes for update
using (public.is_admin())
with check (public.is_admin());

create policy "sourcing_candidate_dedupes_delete_admin"
on public.sourcing_candidate_dedupes for delete
using (public.is_admin());

-- Decision prep (no publishing, just classification + reasons)
create table if not exists public.sourcing_candidate_decisions (
  candidate_id uuid primary key references public.sourcing_sourced_job_candidates(id) on delete cascade,
  policy_version text not null default 'v1',
  decision text not null check (decision in ('auto_publish_candidate', 'manual_review_candidate', 'reject_candidate')),
  score_total int not null default 0,
  blocking_reason_codes jsonb not null default '[]'::jsonb,
  warning_reason_codes jsonb not null default '[]'::jsonb,
  info_reason_codes jsonb not null default '[]'::jsonb,
  computed_at timestamptz not null default now()
);

alter table public.sourcing_candidate_decisions enable row level security;

create policy "sourcing_candidate_decisions_select_admin"
on public.sourcing_candidate_decisions for select
using (public.is_admin());

create policy "sourcing_candidate_decisions_write_admin"
on public.sourcing_candidate_decisions for insert
with check (public.is_admin());

create policy "sourcing_candidate_decisions_update_admin"
on public.sourcing_candidate_decisions for update
using (public.is_admin())
with check (public.is_admin());

create policy "sourcing_candidate_decisions_delete_admin"
on public.sourcing_candidate_decisions for delete
using (public.is_admin());

create table if not exists public.job_shortlist (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (job_id, profile_id)
);

create index if not exists job_shortlist_job_id_idx on public.job_shortlist (job_id);

alter table public.job_shortlist enable row level security;

create policy "job_shortlist_select_owner"
on public.job_shortlist for select
using (
  public.is_admin()
  or exists (
    select 1 from public.jobs j
    where j.id = job_id and j.created_by = auth.uid()
  )
);

create policy "job_shortlist_write_admin"
on public.job_shortlist for insert
with check (public.is_admin());

create policy "job_shortlist_delete_admin"
on public.job_shortlist for delete
using (public.is_admin());

create table if not exists public.start_pack_ledger (
  id uuid primary key default gen_random_uuid(),
  email text,
  work_domain text,
  company_key text,
  company_id uuid,
  profile_id uuid,
  job_id uuid,
  created_at timestamptz not null default now()
);

create unique index if not exists start_pack_ledger_job_id_uidx
  on public.start_pack_ledger (job_id)
  where job_id is not null;

create index if not exists start_pack_ledger_email_idx on public.start_pack_ledger (email);
create index if not exists start_pack_ledger_company_key_idx on public.start_pack_ledger (company_key);
create index if not exists start_pack_ledger_work_domain_idx on public.start_pack_ledger (work_domain);

alter table public.start_pack_ledger enable row level security;

-- Shared atomic counters for paid AI and outbound email.
-- One row per live bucket. Expired rows are deleted in small batches.
-- Anonymous and authenticated roles cannot read or write this table.
-- Only the service role may call the function.

create table if not exists public.rate_limit_buckets (
  bucket text primary key,
  count integer not null default 0 check (count >= 0),
  expires_at timestamptz not null
);

create index if not exists rate_limit_buckets_expires_at_idx
  on public.rate_limit_buckets (expires_at);

alter table public.rate_limit_buckets enable row level security;

revoke all on table public.rate_limit_buckets from public, anon, authenticated;
grant select, insert, update, delete on table public.rate_limit_buckets to service_role;

create or replace function public.consume_rate_limits(p_rules jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  rule jsonb;
  bucket_name text;
  lim integer;
  window_seconds integer;
  cost integer;
  current_count integer;
  exp timestamptz;
  retry_after integer := 1;
  allowed boolean := true;
  existing_rows integer;
begin
  if p_rules is null
     or jsonb_typeof(p_rules) <> 'array'
     or jsonb_array_length(p_rules) < 1
     or jsonb_array_length(p_rules) > 8 then
    return jsonb_build_object('allowed', false, 'retry_after', 60);
  end if;

  delete from public.rate_limit_buckets
  where bucket in (
    select bucket
    from public.rate_limit_buckets
    where expires_at < now()
    order by expires_at
    limit 50
  );

  select count(*) into existing_rows from public.rate_limit_buckets;

  for rule in
    select value
    from jsonb_array_elements(p_rules)
    order by value->>'bucket'
  loop
    bucket_name := left(coalesce(rule->>'bucket', ''), 160);
    lim := (rule->>'limit')::int;
    window_seconds := (rule->>'window_seconds')::int;
    cost := coalesce((rule->>'cost')::int, 1);

    if length(bucket_name) < 3
       or lim is null or lim < 1 or lim > 100000
       or window_seconds is null or window_seconds < 60 or window_seconds > 172800
       or cost < 1 or cost > 8 then
      retry_after := 60;
      raise exception 'rate_limited';
    end if;

    if existing_rows > 20000
       and not exists (select 1 from public.rate_limit_buckets where bucket = bucket_name) then
      retry_after := 60;
      raise exception 'rate_limited';
    end if;

    insert into public.rate_limit_buckets as stored (bucket, count, expires_at)
    values (bucket_name, 0, now() + make_interval(secs => window_seconds))
    on conflict (bucket) do update
    set count = case when stored.expires_at <= now() then 0 else stored.count end,
        expires_at = case
          when stored.expires_at <= now() then excluded.expires_at
          else stored.expires_at
        end
    returning count, expires_at into current_count, exp;

    if current_count + cost > lim then
      allowed := false;
      retry_after := greatest(
        retry_after,
        greatest(1, ceil(extract(epoch from (exp - now())))::int)
      );
    else
      update public.rate_limit_buckets
      set count = count + cost
      where bucket = bucket_name;
    end if;
  end loop;

  if not allowed then
    raise exception 'rate_limited';
  end if;

  return jsonb_build_object('allowed', true, 'retry_after', 0);
exception
  when raise_exception then
    if sqlerrm = 'rate_limited' then
      return jsonb_build_object('allowed', false, 'retry_after', greatest(retry_after, 1));
    end if;
    raise;
end;
$$;

revoke all on function public.consume_rate_limits(jsonb) from public, anon, authenticated;
grant execute on function public.consume_rate_limits(jsonb) to service_role;
