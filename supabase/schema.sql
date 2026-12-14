-- Blocky Animator: online saving. Paste this whole file into Supabase → SQL Editor → New query → Run.
-- It is safe to run more than once.

-- 1. The list of projects (one row per project; the project file itself is in Storage)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default 'Untitled',
  thumb text,                 -- a small picture of the scene (data: URL, about 10 KB)
  size integer,               -- size of the project file in bytes
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists projects_user_updated on public.projects (user_id, updated_at desc);

-- each person sees and changes only their own projects
alter table public.projects enable row level security;
drop policy if exists "own projects: read" on public.projects;
drop policy if exists "own projects: add" on public.projects;
drop policy if exists "own projects: change" on public.projects;
drop policy if exists "own projects: delete" on public.projects;
create policy "own projects: read"   on public.projects for select using (auth.uid() = user_id);
create policy "own projects: add"    on public.projects for insert with check (auth.uid() = user_id);
create policy "own projects: change" on public.projects for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own projects: delete" on public.projects for delete using (auth.uid() = user_id);

-- 2. Where the project files go: a private bucket, one folder per person (<user id>/<project id>.json)
insert into storage.buckets (id, name, public, file_size_limit)
values ('projects', 'projects', false, 52428800)   -- 50 MB per project file
on conflict (id) do nothing;

drop policy if exists "own project files: read" on storage.objects;
drop policy if exists "own project files: add" on storage.objects;
drop policy if exists "own project files: change" on storage.objects;
drop policy if exists "own project files: delete" on storage.objects;
create policy "own project files: read" on storage.objects for select
  using (bucket_id = 'projects' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own project files: add" on storage.objects for insert
  with check (bucket_id = 'projects' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own project files: change" on storage.objects for update
  using (bucket_id = 'projects' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own project files: delete" on storage.objects for delete
  using (bucket_id = 'projects' and (storage.foldername(name))[1] = auth.uid()::text);
