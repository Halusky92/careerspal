-- A signed-in user may create an application only for their own account.
-- Service role writes bypass RLS. No application code inserts on behalf of another user.

drop policy if exists "applications_insert_authenticated" on public.applications;

create policy "applications_insert_own"
on public.applications
for insert
to authenticated
with check (user_id = auth.uid());
