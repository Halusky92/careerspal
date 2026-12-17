-- The ATS slug registry is public.sourcing_discovery_boards.
-- provider + identifier is the unique key: ats provider + normalized board slug.
-- This adds the discovery fields. It does not create a second registry
-- and it does not change sourcing_sources or job ingestion.

alter table public.sourcing_discovery_boards
  add column if not exists api_url text,
  add column if not exists first_seen_at timestamptz,
  add column if not exists last_seen_at timestamptz,
  add column if not exists last_checked_at timestamptz,
  add column if not exists discovery_status text,
  add column if not exists qualification_status text,
  add column if not exists relevant_jobs_count integer,
  add column if not exists qualified_jobs_count integer;

alter table public.sourcing_discovery_boards
  drop constraint if exists sourcing_discovery_boards_discovery_status_check;

alter table public.sourcing_discovery_boards
  add constraint sourcing_discovery_boards_discovery_status_check
  check (discovery_status is null or discovery_status in ('imported', 'checked', 'api_error', 'not_found'));

alter table public.sourcing_discovery_boards
  drop constraint if exists sourcing_discovery_boards_qualification_status_check;

alter table public.sourcing_discovery_boards
  add constraint sourcing_discovery_boards_qualification_status_check
  check (qualification_status is null or qualification_status in ('qualified', 'relevant', 'rejected', 'empty', 'unavailable'));

alter table public.sourcing_discovery_boards
  drop constraint if exists sourcing_discovery_boards_relevant_jobs_count_check;

alter table public.sourcing_discovery_boards
  add constraint sourcing_discovery_boards_relevant_jobs_count_check
  check (relevant_jobs_count is null or relevant_jobs_count >= 0);

alter table public.sourcing_discovery_boards
  drop constraint if exists sourcing_discovery_boards_qualified_jobs_count_check;

alter table public.sourcing_discovery_boards
  add constraint sourcing_discovery_boards_qualified_jobs_count_check
  check (qualified_jobs_count is null or qualified_jobs_count >= 0);

-- An imported row has no review decision and no qualifying count.
-- Job-first still writes both fields when it reviews a board.
alter table public.sourcing_discovery_boards alter column decision drop not null;
alter table public.sourcing_discovery_boards alter column qualifying_jobs drop not null;
alter table public.sourcing_discovery_boards alter column qualifying_jobs drop default;

comment on table public.sourcing_discovery_boards is
  'ATS discovery registry. Unique key is provider (ats_provider) + identifier (normalized board slug). Ingestion stays in sourcing_sources.';

comment on column public.sourcing_discovery_boards.provider is 'ats_provider';
comment on column public.sourcing_discovery_boards.identifier is 'Normalized board slug.';
comment on column public.sourcing_discovery_boards.last_checked_at is
  'Last API attempt. Null on import: importing a row does not mark it checked.';
comment on column public.sourcing_discovery_boards.discovery_status is
  'imported, checked, api_error (retry), or not_found. Null on older job-first rows.';
