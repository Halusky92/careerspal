-- An employer may update an application on their own job, including its status.
-- They may not move it onto another account. Service role and dashboard SQL still can.
-- is_admin() has to bypass row security. The profiles policy calls it, so an invoker
-- function recurses and the employer's own status update never runs.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.applications_lock_user_id()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and new.user_id is distinct from old.user_id
     and coalesce(auth.role(), '') not in ('', 'service_role') then
    raise exception 'application user_id cannot be changed'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists applications_lock_user_id on public.applications;

create trigger applications_lock_user_id
before update on public.applications
for each row
execute function public.applications_lock_user_id();
