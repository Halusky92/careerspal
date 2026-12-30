-- Published jobs were fully readable through the Data API, including apply_url.
-- RLS is row-level, so jobs_select_published still returned the Apply URL to
-- anon and authenticated. A column REVOKE does not stick while table-level
-- SELECT remains. Public pages keep reading through the service role.
-- POST /api/jobs/[id]/apply still loads apply_url with the service role after
-- the Premium check. This does not change prices, Premium rules, or design.

revoke select on table public.jobs from public, anon, authenticated;

do $$
declare
  public_columns text;
begin
  select string_agg(format('%I', column_name), ', ' order by ordinal_position)
    into public_columns
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'jobs'
    and column_name not in (
      'apply_url',
      'stripe_session_id',
      'stripe_payment_status',
      'created_by'
    );

  if public_columns is null then
    raise exception 'jobs has no public columns to grant';
  end if;

  execute format(
    'grant select (%s) on table public.jobs to anon, authenticated',
    public_columns
  );
end $$;

-- Rollback, run only if this migration must be removed:
-- revoke select on table public.jobs from anon, authenticated;
-- grant select on table public.jobs to anon, authenticated;
