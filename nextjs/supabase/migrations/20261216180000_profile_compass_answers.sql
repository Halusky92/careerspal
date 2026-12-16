-- Onboarding answers saved on the profile after a person registers.
alter table public.profiles add column if not exists compass_answers text;
