-- Allow a sourced listing to be rejected for the current posting data.
-- Production still uses the older jobs_status_check. Apply this before any reject write.
-- This file does not change existing rows.

alter table public.jobs drop constraint if exists jobs_status_check;
alter table public.jobs
  add constraint jobs_status_check
  check (status in (
    'draft',
    'published',
    'paused',
    'private',
    'invite_only',
    'pending_review',
    'closed',
    'archived',
    'rejected'
  ));
