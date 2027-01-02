-- Additive post_likes table for Web PWA post hearts; 100% compatible with frozen Android 23 / iOS 24 builds.
create table if not exists public.post_likes (
  post_id uuid not null references public.public_moments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists idx_post_likes_user
  on public.post_likes (user_id);

alter table public.post_likes enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'post_likes' and policyname = 'post_likes_select_auth'
  ) then
    create policy post_likes_select_auth
      on public.post_likes for select to authenticated
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'post_likes' and policyname = 'post_likes_insert_own'
  ) then
    create policy post_likes_insert_own
      on public.post_likes for insert to authenticated
      with check ((select auth.uid()) = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'post_likes' and policyname = 'post_likes_delete_own'
  ) then
    create policy post_likes_delete_own
      on public.post_likes for delete to authenticated
      using ((select auth.uid()) = user_id);
  end if;
end $$;

grant select, insert, delete on public.post_likes to authenticated;

