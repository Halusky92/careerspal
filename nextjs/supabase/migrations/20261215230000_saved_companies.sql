-- A signed-in person can save a company from the heart on a company card.
-- This does not send email. Instant alerts stay on Premium. Free accounts stay on the Tuesday email.

create table if not exists public.saved_companies (
  user_id uuid references public.profiles(id) on delete cascade,
  company_slug text not null,
  created_at timestamptz not null default now(),
  last_notified_at timestamptz,
  primary key (user_id, company_slug)
);

alter table public.saved_companies enable row level security;

drop policy if exists "saved_companies_select_own" on public.saved_companies;
create policy "saved_companies_select_own"
on public.saved_companies for select
using (user_id = auth.uid() or public.is_admin());

drop policy if exists "saved_companies_insert_own" on public.saved_companies;
create policy "saved_companies_insert_own"
on public.saved_companies for insert
with check (user_id = auth.uid());

drop policy if exists "saved_companies_delete_own" on public.saved_companies;
create policy "saved_companies_delete_own"
on public.saved_companies for delete
using (user_id = auth.uid() or public.is_admin());
