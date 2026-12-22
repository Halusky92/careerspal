-- First-party visitor ledger for unique / new / returning counts.
-- Stores a hashed visitor key, not a raw IP, email, or browser fingerprint.

create table if not exists public.site_visitors (
  visitor_key text primary key,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  first_source text,
  first_country text
);

create index if not exists site_visitors_first_seen_idx
  on public.site_visitors (first_seen_at);

create index if not exists site_visitors_last_seen_idx
  on public.site_visitors (last_seen_at);

alter table public.site_visitors enable row level security;

revoke all on table public.site_visitors from public, anon, authenticated;
grant select, insert, update, delete on table public.site_visitors to service_role;

create policy "site_visitors_select_admin"
on public.site_visitors for select
using (public.is_admin());

create index if not exists audit_logs_action_created_idx
  on public.audit_logs (action, created_at);
