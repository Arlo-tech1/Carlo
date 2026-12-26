create table public.carlo_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  plan jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index carlo_projects_owner_updated_idx
  on public.carlo_projects (owner_id, updated_at desc);

alter table public.carlo_projects enable row level security;

grant select, insert, update, delete on public.carlo_projects to authenticated;

create policy "Carlo users read own projects"
  on public.carlo_projects for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "Carlo users create own projects"
  on public.carlo_projects for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "Carlo users update own projects"
  on public.carlo_projects for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Carlo users delete own projects"
  on public.carlo_projects for delete to authenticated
  using ((select auth.uid()) = owner_id);

insert into storage.buckets (id, name, public)
values ('carlo-project-media', 'carlo-project-media', false)
on conflict (id) do update set public = false;

create policy "Carlo users read own project media"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'carlo-project-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "Carlo users upload own project media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'carlo-project-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "Carlo users update own project media"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'carlo-project-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'carlo-project-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "Carlo users delete own project media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'carlo-project-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
