-- Header bell cursor for one account. Opening the bell stores the ids it showed.
alter table public.profiles add column if not exists bell_seen text;

-- Used only when bell_seen is not on profiles yet. One row per account.
create index if not exists audit_logs_header_bell_seen_idx
  on public.audit_logs (actor_id, created_at desc)
  where action = 'header_bell_seen';
