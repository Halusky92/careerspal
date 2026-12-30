-- Public board count generation beside the board index payload.
-- Additive and idempotent with 20261203180000_board_index_counts.sql.
-- The app keeps working if this column is not applied yet.
-- Do not apply from the count-unification change. Apply in a planned window.

alter table public.board_index_snapshot
  add column if not exists counts jsonb;
