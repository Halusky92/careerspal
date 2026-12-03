-- Small homepage count snapshot beside the full board index.
-- Adds a column only. Does not change jobs, companies, or the index payload.
-- The app keeps working if this column is not applied yet.

alter table public.board_index_snapshot
  add column if not exists counts jsonb;
