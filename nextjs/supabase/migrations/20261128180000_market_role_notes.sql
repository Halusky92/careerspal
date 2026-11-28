-- One lasting note per role. The job row can be deleted later; this note stays.
-- Service role only. It is not a public market report.

create table if not exists public.market_role_notes (
  job_id uuid primary key,
  company_name text not null default '',
  title text not null default '',
  category text not null default '',
  location text not null default '',
  work_mode text not null default '',
  salary_text text not null default '',
  salary_min integer,
  salary_max integer,
  salary_currency text not null default '',
  salary_min_first integer,
  salary_max_first integer,
  tools jsonb not null default '[]'::jsonb,
  origin text not null default '',
  opened_at timestamptz not null,
  last_seen_at timestamptz not null,
  closed_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists market_role_notes_category_opened_idx
  on public.market_role_notes (category, opened_at desc);

alter table public.market_role_notes enable row level security;
alter table public.market_role_notes force row level security;

revoke all on table public.market_role_notes from public, anon, authenticated;
grant select, insert, update on table public.market_role_notes to service_role;
