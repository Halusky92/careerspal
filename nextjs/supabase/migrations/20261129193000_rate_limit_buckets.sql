-- Shared atomic counters for paid AI and outbound email.
-- One row per live bucket. Expired rows are deleted in small batches.
-- Anonymous and authenticated roles cannot read or write this table.
-- Only the service role may call the function.

create table if not exists public.rate_limit_buckets (
  bucket text primary key,
  count integer not null default 0 check (count >= 0),
  expires_at timestamptz not null
);

create index if not exists rate_limit_buckets_expires_at_idx
  on public.rate_limit_buckets (expires_at);

alter table public.rate_limit_buckets enable row level security;

revoke all on table public.rate_limit_buckets from public, anon, authenticated;
grant select, insert, update, delete on table public.rate_limit_buckets to service_role;

create or replace function public.consume_rate_limits(p_rules jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  rule jsonb;
  bucket_name text;
  lim integer;
  window_seconds integer;
  cost integer;
  current_count integer;
  exp timestamptz;
  retry_after integer := 1;
  allowed boolean := true;
  existing_rows integer;
begin
  if p_rules is null
     or jsonb_typeof(p_rules) <> 'array'
     or jsonb_array_length(p_rules) < 1
     or jsonb_array_length(p_rules) > 8 then
    return jsonb_build_object('allowed', false, 'retry_after', 60);
  end if;

  delete from public.rate_limit_buckets
  where bucket in (
    select bucket
    from public.rate_limit_buckets
    where expires_at < now()
    order by expires_at
    limit 50
  );

  select count(*) into existing_rows from public.rate_limit_buckets;

  for rule in
    select value
    from jsonb_array_elements(p_rules)
    order by value->>'bucket'
  loop
    bucket_name := left(coalesce(rule->>'bucket', ''), 160);
    lim := (rule->>'limit')::int;
    window_seconds := (rule->>'window_seconds')::int;
    cost := coalesce((rule->>'cost')::int, 1);

    if length(bucket_name) < 3
       or lim is null or lim < 1 or lim > 100000
       or window_seconds is null or window_seconds < 60 or window_seconds > 172800
       or cost < 1 or cost > 8 then
      retry_after := 60;
      raise exception 'rate_limited';
    end if;

    if existing_rows > 20000
       and not exists (select 1 from public.rate_limit_buckets where bucket = bucket_name) then
      retry_after := 60;
      raise exception 'rate_limited';
    end if;

    insert into public.rate_limit_buckets as stored (bucket, count, expires_at)
    values (bucket_name, 0, now() + make_interval(secs => window_seconds))
    on conflict (bucket) do update
    set count = case when stored.expires_at <= now() then 0 else stored.count end,
        expires_at = case
          when stored.expires_at <= now() then excluded.expires_at
          else stored.expires_at
        end
    returning count, expires_at into current_count, exp;

    if current_count + cost > lim then
      allowed := false;
      retry_after := greatest(
        retry_after,
        greatest(1, ceil(extract(epoch from (exp - now())))::int)
      );
    else
      update public.rate_limit_buckets
      set count = count + cost
      where bucket = bucket_name;
    end if;
  end loop;

  if not allowed then
    raise exception 'rate_limited';
  end if;

  return jsonb_build_object('allowed', true, 'retry_after', 0);
exception
  when raise_exception then
    if sqlerrm = 'rate_limited' then
      return jsonb_build_object('allowed', false, 'retry_after', greatest(retry_after, 1));
    end if;
    raise;
end;
$$;

revoke all on function public.consume_rate_limits(jsonb) from public, anon, authenticated;
grant execute on function public.consume_rate_limits(jsonb) to service_role;
