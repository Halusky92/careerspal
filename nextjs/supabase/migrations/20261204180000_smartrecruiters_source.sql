-- SmartRecruiters is a fourth public ATS source.
-- This does not change Premium, Google Indexing, or who is allowed to publish.

alter table public.sourcing_sources drop constraint if exists sourcing_sources_source_type_check;
alter table public.sourcing_sources
  add constraint sourcing_sources_source_type_check
  check (source_type in ('greenhouse', 'lever', 'ashby', 'smartrecruiters', 'workable', 'direct_custom', 'unknown'));

alter table public.jobs drop constraint if exists jobs_origin_check;
alter table public.jobs
  add constraint jobs_origin_check
  check (origin is null or origin in ('employer', 'greenhouse', 'ashby', 'lever', 'smartrecruiters', 'sourced'));
