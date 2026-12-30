-- Safe remainder of the old employer dashboard migration.
-- Original file: 20261102_employer_dashboard.sql
--
-- Superseded and intentionally omitted:
--   * jobs_status_check rewrite. Later migrations own listing status,
--     including rejected in 20261230123000_jobs_status_rejected.sql.
--   * jobs.origin default, backfill, and greenhouse rewrite.
--     Origin now comes from 20261120220000_company_access.sql and
--     20261204180000_smartrecruiters_source.sql.
--
-- This file only adds the claim columns that production still lacks.
-- Do not restore the original status or origin statements.

alter table public.companies add column if not exists claimed_by uuid references public.profiles(id) on delete set null;
alter table public.companies add column if not exists founding_expires_at timestamptz;
