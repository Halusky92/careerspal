-- Column REVOKEs do not remove a table-level INSERT or UPDATE grant.
-- Jobs and companies still had table-level writes, and profiles still had
-- table-level INSERT, so a signed-in user could name role, status, payment
-- and verified in a statement. The trigger rewrote those values. This
-- removes the statement privilege itself. Service role and the signup
-- trigger are unchanged.

revoke insert, update on table public.jobs from anon, authenticated;
revoke insert, update on table public.companies from anon, authenticated;
revoke insert on table public.profiles from anon, authenticated;
