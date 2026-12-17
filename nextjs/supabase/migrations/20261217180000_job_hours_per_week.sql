-- Hours the employer stated. Part-time pay stays the full-time band and is labeled as such.
alter table public.jobs
  add column if not exists hours_per_week integer;
