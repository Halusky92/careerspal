-- Records which qualification rule set last accepted a candidate.
-- Nightly hash skip uses this id. An empty id does not allow skip.
-- A scoring or rule change updates the code id and invalidates skip.
-- Does not change qualification or publishing rules. Do not apply until this PR is approved.

alter table public.sourcing_sourced_job_candidates
  add column if not exists qualification_rules_id text;
