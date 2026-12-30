-- Item 6: cheaper description search, and catalog freshness that ignores telemetry.
-- Search stays description ILIKE on published jobs, so match ids stay the same.
-- Apply in a planned migration window.
--
-- Rollback:
--   drop index if exists public.jobs_description_trgm_idx;
--   drop trigger if exists jobs_set_updated_at on public.jobs;
--   create trigger jobs_set_updated_at
--     before update on public.jobs
--     for each row execute function public.set_updated_at();
--   drop function if exists public.set_jobs_updated_at();
-- Leave pg_trgm installed.

create extension if not exists pg_trgm with schema extensions;

-- gin_trgm_ops lets the existing ILIKE '%query%' predicate use this index.
create index if not exists jobs_description_trgm_idx
  on public.jobs
  using gin (description extensions.gin_trgm_ops);

-- View, match, and last-seen writes keep the previous updated_at.
-- Any other jobs column change still bumps updated_at.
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

drop trigger if exists jobs_set_updated_at on public.jobs;
create trigger jobs_set_updated_at
before update on public.jobs
for each row execute function public.set_jobs_updated_at();
