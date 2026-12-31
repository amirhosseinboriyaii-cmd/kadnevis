create table if not exists public.knkm_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.knkm_admins enable row level security;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.is_knkm_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.knkm_admins
    where user_id = auth.uid()
  );
$$;

revoke all on function private.is_knkm_admin() from public, anon, authenticated;
grant execute on function private.is_knkm_admin() to authenticated;

create or replace function public.is_knkm_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.is_knkm_admin();
$$;

revoke all on function public.is_knkm_admin() from public, anon, authenticated;
grant execute on function public.is_knkm_admin() to authenticated;

create table if not exists public.knkm_content (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('games', 'music', 'videos')),
  name text not null,
  category text not null default 'عمومی',
  description text not null,
  icon text not null default '✦',
  file_path text,
  file_name text,
  video_url text,
  thumbnail_path text,
  legacy_id text unique,
  created_at timestamptz not null default now(),
  constraint knkm_content_media_check check (
    (type = 'videos' and video_url is not null and thumbnail_path is not null and file_path is null)
    or (type in ('games', 'music') and file_path is not null and video_url is null and thumbnail_path is null)
  )
);

alter table public.knkm_content enable row level security;
grant select on public.knkm_content to anon, authenticated;
grant insert, update, delete on public.knkm_content to authenticated;

drop policy if exists "Public can read published content" on public.knkm_content;
create policy "Public can read published content"
  on public.knkm_content for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins can publish content" on public.knkm_content;
create policy "Admins can publish content"
  on public.knkm_content for insert
  to authenticated
  with check (public.is_knkm_admin());

drop policy if exists "Admins can update content" on public.knkm_content;
create policy "Admins can update content"
  on public.knkm_content for update
  to authenticated
  using (public.is_knkm_admin())
  with check (public.is_knkm_admin());

drop policy if exists "Admins can delete content" on public.knkm_content;
create policy "Admins can delete content"
  on public.knkm_content for delete
  to authenticated
  using (public.is_knkm_admin());

insert into storage.buckets (id, name, public, file_size_limit)
values ('knkm-public', 'knkm-public', true, 209715200)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit;

drop policy if exists "Public can read published media" on storage.objects;
create policy "Public can read published media"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'knkm-public');

drop policy if exists "Admins can upload published media" on storage.objects;
create policy "Admins can upload published media"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'knkm-public' and public.is_knkm_admin());

drop policy if exists "Admins can update published media" on storage.objects;
create policy "Admins can update published media"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'knkm-public' and public.is_knkm_admin())
  with check (bucket_id = 'knkm-public' and public.is_knkm_admin());

drop policy if exists "Admins can delete published media" on storage.objects;
create policy "Admins can delete published media"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'knkm-public' and public.is_knkm_admin());
