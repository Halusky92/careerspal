-- Search tabs on /jobs. One row per account.
-- blank and compass exist for every account. extra stays null until Premium adds it.

create table if not exists public.search_tabs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  blank jsonb not null default '{}'::jsonb,
  compass jsonb not null default '{}'::jsonb,
  extra jsonb,
  updated_at timestamptz not null default now()
);

alter table public.search_tabs enable row level security;

drop policy if exists "search_tabs_select_own" on public.search_tabs;
create policy "search_tabs_select_own"
on public.search_tabs for select
using (user_id = auth.uid() or public.is_admin());

drop policy if exists "search_tabs_insert_own" on public.search_tabs;
create policy "search_tabs_insert_own"
on public.search_tabs for insert
with check (user_id = auth.uid());

drop policy if exists "search_tabs_update_own" on public.search_tabs;
create policy "search_tabs_update_own"
on public.search_tabs for update
using (user_id = auth.uid() or public.is_admin());
