-- The account API is not the only writer. A signed-in user can insert into files
-- through PostgREST. Keep CV data URLs, and reject every other URL, for every role.
-- Only authenticated users may insert, and only for their own account.

drop policy if exists "files_insert_own" on public.files;

create policy "files_insert_own"
on public.files
for insert
to authenticated
with check (user_id = auth.uid());

alter table public.files
drop constraint if exists files_url_account_upload;

alter table public.files
add constraint files_url_account_upload check (
  length(url) <= 12582912
  and mime_type in (
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  )
  and position('<' in url) = 0
  and url !~ '[[:space:]]'
  and (
    (
      mime_type = 'application/pdf'
      and (
        left(url, length('data:application/pdf;base64,')) = 'data:application/pdf;base64,'
        or left(url, length('data:;base64,')) = 'data:;base64,'
      )
      and substring(url from position(',' in url) + 1) like 'JVBERi0%'
    )
    or (
      mime_type = 'application/msword'
      and left(url, length('data:application/msword;base64,')) = 'data:application/msword;base64,'
      and substring(url from position(',' in url) + 1) like '0M8R4KGx%'
    )
    or (
      mime_type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      and left(url, length('data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,'))
        = 'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,'
      and substring(url from position(',' in url) + 1) like 'UEsDB%'
    )
  )
  and substring(url from position(',' in url) + 1) ~ '^[A-Za-z0-9+/]+=*$'
);
