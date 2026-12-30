-- Shared salary snapshot beside the board index.
-- Adds columns only. Does not change jobs, companies, or the index payload.
-- The app keeps working if these columns are not applied yet.

alter table public.board_index_snapshot
  add column if not exists salary_payload jsonb;

alter table public.board_index_snapshot
  add column if not exists salary_built_at timestamptz;
