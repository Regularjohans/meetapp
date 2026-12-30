-- Additive comment replies (nullable parent_comment_id) and comment likes tables
-- 100% backward-compatible with active Android 23 and iOS 24 store builds.

alter table public.activity_comments
  add column if not exists parent_comment_id uuid references public.activity_comments(id) on delete set null;

create index if not exists idx_activity_comments_parent
  on public.activity_comments (parent_comment_id)
  where parent_comment_id is not null;

alter table public.post_comments
  add column if not exists parent_comment_id uuid references public.post_comments(id) on delete set null;

create index if not exists idx_post_comments_parent
  on public.post_comments (parent_comment_id)
  where parent_comment_id is not null;

create table if not exists public.activity_comment_likes (
  comment_id uuid not null references public.activity_comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create index if not exists idx_activity_comment_likes_user
  on public.activity_comment_likes (user_id);

alter table public.activity_comment_likes enable row level security;

create table if not exists public.post_comment_likes (
  comment_id uuid not null references public.post_comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create index if not exists idx_post_comment_likes_user
  on public.post_comment_likes (user_id);

alter table public.post_comment_likes enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'activity_comment_likes' and policyname = 'activity_comment_likes_select_auth'
  ) then
    create policy activity_comment_likes_select_auth
      on public.activity_comment_likes for select to authenticated
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'activity_comment_likes' and policyname = 'activity_comment_likes_insert_own'
  ) then
    create policy activity_comment_likes_insert_own
      on public.activity_comment_likes for insert to authenticated
      with check ((select auth.uid()) = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'activity_comment_likes' and policyname = 'activity_comment_likes_delete_own'
  ) then
    create policy activity_comment_likes_delete_own
      on public.activity_comment_likes for delete to authenticated
      using ((select auth.uid()) = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'post_comment_likes' and policyname = 'post_comment_likes_select_auth'
  ) then
    create policy post_comment_likes_select_auth
      on public.post_comment_likes for select to authenticated
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'post_comment_likes' and policyname = 'post_comment_likes_insert_own'
  ) then
    create policy post_comment_likes_insert_own
      on public.post_comment_likes for insert to authenticated
      with check ((select auth.uid()) = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'post_comment_likes' and policyname = 'post_comment_likes_delete_own'
  ) then
    create policy post_comment_likes_delete_own
      on public.post_comment_likes for delete to authenticated
      using ((select auth.uid()) = user_id);
  end if;
end $$;

grant select, insert, delete on public.activity_comment_likes, public.post_comment_likes to authenticated;
