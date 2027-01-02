-- BASELINE ONLY. Apply supabase/migrations in order after this file.
-- Do not rerun this baseline on a live project: migrations define the current photo-free app.
                                                                    -- Wanna Join? Supabase Schema, Row Level Security (RLS), and Storage Policies
                                                                    -- Anti-vanity & zero-judgment: profiles contain ONLY display_name, home_city, and completed_count.
                                                                    -- Never add avatar_url, profile photos, or gender fields.

                                                                    create extension if not exists pgcrypto;
                                                                    create schema if not exists private;

                                                                    -- Allow RLS policies to call helper functions in `private` without exposing `private` to PostgREST.
                                                                    grant usage on schema private to anon, authenticated;

                                                                    -- ============================================================================
                                                                    -- 1. TABLES
                                                                    -- ============================================================================

                                                                    create table if not exists public.profiles (
                                                                      id uuid primary key references auth.users(id) on delete cascade,
                                                                      display_name text not null check (char_length(trim(display_name)) between 1 and 40),
                                                                      home_city text not null default 'Oslo' check (char_length(trim(home_city)) between 1 and 50),
                                                                      completed_count integer not null default 0 check (completed_count >= 0),
                                                                      created_at timestamptz not null default now(),
                                                                      updated_at timestamptz not null default now()
                                                                    );

                                                                    create table if not exists public.activities (
                                                                      id uuid primary key default gen_random_uuid(),
                                                                      creator_id uuid not null references public.profiles(id) on delete cascade,
                                                                      title text not null check (char_length(trim(title)) between 1 and 90),
                                                                      category text not null check (
                                                                        category in (
                                                                          'Walk',
                                                                          'Phone Call',
                                                                          'Sport',
                                                                          'Music',
                                                                          'Humane Help',
                                                                          'Drink / Coffee',
                                                                          'Other'
                                                                        )
                                                                      ),
                                                                      categories text[] not null default '{}',
                                                                      city text not null default 'Oslo',
                                                                      meeting_spot text,
                                                                      is_phone_call boolean not null default false,
                                                                      activity_date date not null,
                                                                      start_time time not null,
                                                                      end_time time not null,
                                                                      max_people integer not null default 2 check (max_people between 2 and 12),
                                                                      status text not null default 'open' check (status in ('open', 'active', 'completed', 'ended_early')),
                                                                      started_at timestamptz,
                                                                      completed_at timestamptz,
                                                                      created_at timestamptz not null default now(),
                                                                      constraint activities_nonzero_duration check (end_time <> start_time)
                                                                    );

                                                                    -- Idempotent multi-category migration & backfill for existing databases
                                                                    alter table public.activities
                                                                      add column if not exists categories text[] not null default '{}';

                                                                    update public.activities
                                                                    set categories = array[category]
                                                                    where coalesce(array_length(categories, 1), 0) = 0;

                                                                    create table if not exists public.participants (
                                                                      id uuid primary key default gen_random_uuid(),
                                                                      activity_id uuid not null references public.activities(id) on delete cascade,
                                                                      user_id uuid not null references public.profiles(id) on delete cascade,
                                                                      role text not null default 'guest' check (role in ('host', 'guest')),
                                                                      status text not null default 'joined' check (status in ('joined', 'checked_in', 'walked_away', 'left')),
                                                                      checkin_lat double precision,
                                                                      checkin_lng double precision,
                                                                      checkin_photo_path text,
                                                                      checked_in_at timestamptz,
                                                                      created_at timestamptz not null default now(),
                                                                      unique (activity_id, user_id)
                                                                    );

                                                                    -- Public-safe aggregate count table (replaces any SECURITY DEFINER view)
                                                                    -- Kept in sync automatically by trigger so Explore never reads raw participants GPS/vault columns.
                                                                    drop view if exists public.activity_participant_counts;
                                                                    create table if not exists public.activity_participant_counts (
                                                                      activity_id uuid primary key references public.activities(id) on delete cascade,
                                                                      participant_count integer not null default 0 check (participant_count >= 0)
                                                                    );

                                                                    create table if not exists public.safety_flags (
                                                                      id uuid primary key default gen_random_uuid(),
                                                                      activity_id uuid not null references public.activities(id) on delete cascade,
                                                                      reporter_id uuid not null references public.profiles(id) on delete cascade,
                                                                      reason text not null,
                                                                      details text default '',
                                                                      retain_vault_evidence boolean not null default true,
                                                                      created_at timestamptz not null default now()
                                                                    );

                                                                    create table if not exists public.public_moments (
                                                                      id uuid primary key default gen_random_uuid(),
                                                                      activity_id uuid not null references public.activities(id) on delete cascade,
                                                                      author_id uuid not null references public.profiles(id) on delete cascade,
                                                                      reflection text not null check (char_length(trim(reflection)) between 1 and 280),
                                                                      photo_url text,
                                                                      approved_by uuid[] not null default '{}',
                                                                      is_published boolean not null default false,
                                                                      published_at timestamptz,
                                                                      created_at timestamptz not null default now(),
                                                                      unique (activity_id)
                                                                    );

                                                                    create table if not exists public.blocked_users (
                                                                      id uuid primary key default gen_random_uuid(),
                                                                      blocker_id uuid not null references public.profiles(id) on delete cascade,
                                                                      blocked_id uuid not null references public.profiles(id) on delete cascade,
                                                                      created_at timestamptz not null default now(),
                                                                      unique (blocker_id, blocked_id),
                                                                      constraint blocked_users_no_self check (blocker_id <> blocked_id)
                                                                    );

                                                                    create table if not exists public.content_reports (
                                                                      id uuid primary key default gen_random_uuid(),
                                                                      reporter_id uuid not null references public.profiles(id) on delete cascade,
                                                                      target_type text not null check (target_type in ('activity', 'moment', 'user')),
                                                                      target_id text not null,
                                                                      reason text not null,
                                                                      details text default '',
                                                                      created_at timestamptz not null default now()
                                                                    );

                                                                    -- ============================================================================
                                                                    -- 2. HELPER FUNCTIONS, TRIGGERS & RPCs
                                                                    -- ============================================================================

                                                                    -- Non-exposed schema helper prevents infinite recursion in participants RLS policies.
                                                                    create or replace function private.is_activity_participant(p_activity_id uuid, p_user_id uuid)
                                                                    returns boolean
                                                                    language sql
                                                                    stable
                                                                    security definer
                                                                    set search_path = public
                                                                    as $$
                                                                      select p_user_id is not null and exists (
                                                                        select 1
                                                                        from public.participants
                                                                        where activity_id = p_activity_id
                                                                          and user_id = p_user_id
                                                                          and status <> 'left'
                                                                      );
                                                                    $$;

                                                                    revoke all on function private.is_activity_participant(uuid, uuid) from public;
                                                                    grant execute on function private.is_activity_participant(uuid, uuid) to anon, authenticated;

                                                                    -- Keep public.activity_participant_counts synced whenever participants change.
                                                                    create or replace function private.sync_activity_participant_count()
                                                                    returns trigger
                                                                    language plpgsql
                                                                    security definer
                                                                    set search_path = public
                                                                    as $$
                                                                    declare
                                                                      v_activity_id uuid;
                                                                      v_count integer;
                                                                    begin
                                                                      v_activity_id := coalesce(new.activity_id, old.activity_id);

                                                                      if exists (select 1 from public.activities where id = v_activity_id) then
                                                                        select count(*)::integer into v_count
                                                                        from public.participants
                                                                        where activity_id = v_activity_id
                                                                          and status <> 'left';

                                                                        insert into public.activity_participant_counts (activity_id, participant_count)
                                                                        values (v_activity_id, coalesce(v_count, 0))
                                                                        on conflict (activity_id) do update
                                                                          set participant_count = excluded.participant_count;
                                                                      end if;

                                                                      return null;
                                                                    end;
                                                                    $$;

                                                                    revoke all on function private.sync_activity_participant_count() from public;

                                                                    drop trigger if exists trg_sync_activity_participant_count on public.participants;
                                                                    create trigger trg_sync_activity_participant_count
                                                                    after insert or update or delete on public.participants
                                                                    for each row execute function private.sync_activity_participant_count();

                                                                    -- Enforce mutual consent & prevent consent spoofing on public_moments.
                                                                    create or replace function private.sync_public_moment_publication()
                                                                    returns trigger
                                                                    language plpgsql
                                                                    security definer
                                                                    set search_path = public
                                                                    as $$
                                                                    declare
                                                                      required_ids uuid[];
                                                                      v_uid uuid := auth.uid();
                                                                    begin
                                                                      if v_uid is not null then
                                                                        if tg_op = 'INSERT' then
                                                                          -- Authors can only record their own consent on insert
                                                                          new.approved_by := array[v_uid];
                                                                        elsif tg_op = 'UPDATE' then
                                                                          if new.activity_id <> old.activity_id or new.author_id <> old.author_id then
                                                                            raise exception 'Cannot reassign moment activity or author';
                                                                          end if;

                                                                          if (new.reflection is distinct from old.reflection or new.photo_url is distinct from old.photo_url)
                                                                            and (v_uid <> old.author_id or old.is_published = true) then
                                                                            raise exception 'Only the author can edit an unpublished reflection';
                                                                          end if;

                                                                          if exists (
                                                                            select 1
                                                                            from unnest(new.approved_by) as u
                                                                            where not (u = any(old.approved_by))
                                                                              and u <> v_uid
                                                                          ) then
                                                                            raise exception 'You can only record your own consent';
                                                                          end if;
                                                                        end if;
                                                                      end if;

                                                                      select array_agg(user_id)
                                                                      into required_ids
                                                                      from public.participants
                                                                      where activity_id = new.activity_id
                                                                        and status in ('joined', 'checked_in');

                                                                      if required_ids is not null
                                                                        and array_length(required_ids, 1) >= 2
                                                                        and new.approved_by @> required_ids then
                                                                        new.is_published := true;
                                                                        new.published_at := coalesce(new.published_at, now());
                                                                      else
                                                                        new.is_published := false;
                                                                        new.published_at := null;
                                                                      end if;

                                                                      return new;
                                                                    end;
                                                                    $$;

                                                                    revoke all on function private.sync_public_moment_publication() from public;

                                                                    drop trigger if exists trg_sync_public_moment_publication on public.public_moments;
                                                                    create trigger trg_sync_public_moment_publication
                                                                    before insert or update on public.public_moments
                                                                    for each row execute function private.sync_public_moment_publication();

                                                                    -- Security Fix 2: Protect profiles.completed_count from direct client tampering.
                                                                    create or replace function private.protect_profile_completed_count()
                                                                    returns trigger
                                                                    language plpgsql
                                                                    security definer
                                                                    set search_path = public
                                                                    as $$
                                                                    begin
                                                                      if auth.uid() is not null
                                                                        and current_setting('app.allow_completed_increment', true) is distinct from '1' then
                                                                        new.completed_count := old.completed_count;
                                                                      end if;
                                                                      return new;
                                                                    end;
                                                                    $$;

                                                                    revoke all on function private.protect_profile_completed_count() from public;

                                                                    drop trigger if exists trg_protect_profile_completed_count on public.profiles;
                                                                    create trigger trg_protect_profile_completed_count
                                                                    before update on public.profiles
                                                                    for each row execute function private.protect_profile_completed_count();

                                                                    -- Security Fix 2: Enforce participant role, max_people capacity, and in-person check-in requirements.
                                                                    create or replace function private.guard_participant_write()
                                                                    returns trigger
                                                                    language plpgsql
                                                                    security definer
                                                                    set search_path = public
                                                                    as $$
                                                                    declare
                                                                      v_creator_id uuid;
                                                                      v_max_people integer;
                                                                      v_is_phone_call boolean;
                                                                      v_active_count integer;
                                                                    begin
                                                                      select creator_id, max_people, is_phone_call
                                                                      into v_creator_id, v_max_people, v_is_phone_call
                                                                      from public.activities
                                                                      where id = new.activity_id;

                                                                      if v_creator_id is null then
                                                                        raise exception 'Activity not found';
                                                                      end if;

                                                                      new.role := case when new.user_id = v_creator_id then 'host' else 'guest' end;

                                                                      if (tg_op = 'INSERT' and new.status <> 'left')
                                                                        or (tg_op = 'UPDATE' and old.status = 'left' and new.status <> 'left') then
                                                                        select count(*)::integer into v_active_count
                                                                        from public.participants
                                                                        where activity_id = new.activity_id
                                                                          and status <> 'left';

                                                                        if v_active_count >= v_max_people then
                                                                          raise exception 'This activity is already full';
                                                                        end if;
                                                                      end if;

                                                                      if new.status = 'checked_in' and not v_is_phone_call then
                                                                        if new.checkin_lat is null
                                                                          or new.checkin_lng is null
                                                                          or new.checkin_photo_path is distinct from (new.activity_id::text || '/' || new.user_id::text || '.jpg') then
                                                                          raise exception 'In-person check-in requires GPS coordinates and a private safety-vault photo';
                                                                        end if;
                                                                      end if;

                                                                      return new;
                                                                    end;
                                                                    $$;

                                                                    revoke all on function private.guard_participant_write() from public;

                                                                    drop trigger if exists trg_guard_participant_write on public.participants;
                                                                    create trigger trg_guard_participant_write
                                                                    before insert or update on public.participants
                                                                    for each row execute function private.guard_participant_write();

                                                                    -- Security Fix 3: Guard activities updates by non-creators & require complete_activity() RPC.
                                                                    create or replace function private.sync_activity_categories()
                                                                    returns trigger
                                                                    language plpgsql
                                                                    security definer
                                                                    set search_path = public
                                                                    as $$
                                                                    declare
                                                                      allowed text[] := array['Walk', 'Phone Call', 'Sport', 'Music', 'Humane Help', 'Drink / Coffee', 'Other'];
                                                                      cat text;
                                                                    begin
                                                                      if coalesce(array_length(new.categories, 1), 0) = 0 then
                                                                        new.categories := array[coalesce(new.category, 'Other')];
                                                                      end if;

                                                                      foreach cat in array new.categories loop
                                                                        if not (cat = any(allowed)) then
                                                                          raise exception 'Invalid category: %', cat;
                                                                        end if;
                                                                      end loop;

                                                                      new.category := coalesce(new.categories[1], 'Other');
                                                                      if 'Phone Call' = any(new.categories) and array_length(new.categories, 1) = 1 then
                                                                        new.is_phone_call := true;
                                                                      end if;

                                                                      return new;
                                                                    end;
                                                                    $$;

                                                                    revoke all on function private.sync_activity_categories() from public;

                                                                    drop trigger if exists trg_sync_activity_categories on public.activities;
                                                                    create trigger trg_sync_activity_categories
                                                                    before insert or update on public.activities
                                                                    for each row execute function private.sync_activity_categories();

                                                                    create or replace function private.guard_activity_update()
                                                                    returns trigger
                                                                    language plpgsql
                                                                    security definer
                                                                    set search_path = public
                                                                    as $$
                                                                    declare
                                                                      v_checked_in integer;
                                                                    begin
                                                                      if auth.uid() is not null then
                                                                        if new.status = 'completed'
                                                                          and old.status is distinct from 'completed'
                                                                          and current_setting('app.allow_activity_complete', true) is distinct from '1' then
                                                                          raise exception 'Use complete_activity() RPC to complete an activity';
                                                                        end if;

                                                                        if auth.uid() <> old.creator_id then
                                                                          if new.creator_id is distinct from old.creator_id
                                                                            or new.title is distinct from old.title
                                                                            or new.category is distinct from old.category
                                                                            or new.categories is distinct from old.categories
                                                                            or new.city is distinct from old.city
                                                                            or new.meeting_spot is distinct from old.meeting_spot
                                                                            or new.is_phone_call is distinct from old.is_phone_call
                                                                            or new.activity_date is distinct from old.activity_date
                                                                            or new.start_time is distinct from old.start_time
                                                                            or new.end_time is distinct from old.end_time
                                                                            or new.max_people is distinct from old.max_people then
                                                                            raise exception 'Only the activity creator can edit activity details';
                                                                          end if;
                                                                        end if;

                                                                        if old.status = 'open' and new.status = 'active' and not old.is_phone_call then
                                                                          select count(*)::integer into v_checked_in
                                                                          from public.participants
                                                                          where activity_id = new.id
                                                                            and status = 'checked_in';

                                                                          if v_checked_in < 2 then
                                                                            raise exception 'In-person activity requires at least 2 checked-in participants';
                                                                          end if;
                                                                        end if;
                                                                      end if;

                                                                      return new;
                                                                    end;
                                                                    $$;

                                                                    revoke all on function private.guard_activity_update() from public;

                                                                    drop trigger if exists trg_guard_activity_update on public.activities;
                                                                    create trigger trg_guard_activity_update
                                                                    before update on public.activities
                                                                    for each row execute function private.guard_activity_update();

                                                                    -- Complete an activity and increment completed_count for active participants.
                                                                    create or replace function public.complete_activity(p_activity_id uuid)
                                                                    returns void
                                                                    language plpgsql
                                                                    security definer
                                                                    set search_path = public, private
                                                                    as $$
                                                                    declare
                                                                      v_status text;
                                                                    begin
                                                                      if auth.uid() is null then
                                                                        raise exception 'Authentication required';
                                                                      end if;

                                                                      if not private.is_activity_participant(p_activity_id, auth.uid()) then
                                                                        raise exception 'Only participants can complete this activity';
                                                                      end if;

                                                                      select status into v_status
                                                                      from public.activities
                                                                      where id = p_activity_id
                                                                      for update;

                                                                      if v_status is null then
                                                                        raise exception 'Activity not found';
                                                                      end if;

                                                                      if v_status <> 'completed' then
                                                                        perform set_config('app.allow_activity_complete', '1', true);
                                                                        perform set_config('app.allow_completed_increment', '1', true);

                                                                        update public.activities
                                                                        set status = 'completed',
                                                                            completed_at = now()
                                                                        where id = p_activity_id;

                                                                        update public.profiles
                                                                        set completed_count = completed_count + 1,
                                                                            updated_at = now()
                                                                        where id in (
                                                                          select user_id
                                                                          from public.participants
                                                                          where activity_id = p_activity_id
                                                                            and status in ('joined', 'checked_in')
                                                                        );
                                                                      end if;
                                                                    end;
                                                                    $$;

                                                                    revoke all on function public.complete_activity(uuid) from public;
                                                                    grant execute on function public.complete_activity(uuid) to authenticated;

                                                                    -- Fallback SQL RPC for deleting profile/relational data if delete-account Edge Function is not yet deployed.
                                                                    create or replace function public.delete_my_profile_data()
                                                                    returns void
                                                                    language plpgsql
                                                                    security definer
                                                                    set search_path = public
                                                                    as $$
                                                                    declare
                                                                      v_uid uuid := auth.uid();
                                                                    begin
                                                                      if v_uid is null then
                                                                        raise exception 'Authentication required';
                                                                      end if;

                                                                      delete from public.blocked_users where blocker_id = v_uid or blocked_id = v_uid;
                                                                      delete from public.public_moments where author_id = v_uid;
                                                                      delete from public.participants where user_id = v_uid;
                                                                      delete from public.activities where creator_id = v_uid;
                                                                      delete from public.profiles where id = v_uid;
                                                                    end;
                                                                    $$;

                                                                    revoke all on function public.delete_my_profile_data() from public;
grant execute on function public.delete_my_profile_data() to authenticated;

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.activities enable row level security;
alter table public.participants enable row level security;
alter table public.activity_participant_counts enable row level security;
alter table public.safety_flags enable row level security;
alter table public.public_moments enable row level security;
alter table public.blocked_users enable row level security;
alter table public.content_reports enable row level security;

-- PROFILES
drop policy if exists "profiles_public_read" on public.profiles;
create policy "profiles_public_read"
  on public.profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ACTIVITIES
drop policy if exists "activities_public_read" on public.activities;
create policy "activities_public_read"
  on public.activities for select
  to anon, authenticated
  using (true);

drop policy if exists "activities_insert_creator" on public.activities;
create policy "activities_insert_creator"
  on public.activities for insert
  to authenticated
  with check ((select auth.uid()) = creator_id);

drop policy if exists "activities_update_participants" on public.activities;
create policy "activities_update_participants"
  on public.activities for update
  to authenticated
  using (
    (select auth.uid()) = creator_id
    or private.is_activity_participant(id, (select auth.uid()))
  )
  with check (
    (select auth.uid()) = creator_id
    or private.is_activity_participant(id, (select auth.uid()))
  );

-- PARTICIPANTS (check-in status visible to co-participants; GPS & vault paths NEVER readable by clients)
revoke select on public.participants from anon, authenticated;
grant select (id, activity_id, user_id, role, status, checked_in_at, created_at)
  on public.participants to authenticated;

drop policy if exists "participants_select_same_activity" on public.participants;
create policy "participants_select_same_activity"
  on public.participants for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or private.is_activity_participant(activity_id, (select auth.uid()))
  );

drop policy if exists "participants_insert_self" on public.participants;
create policy "participants_insert_self"
  on public.participants for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "participants_update_self" on public.participants;
create policy "participants_update_self"
  on public.participants for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ACTIVITY PARTICIPANT COUNTS (public aggregate count only)
drop policy if exists "activity_counts_public_read" on public.activity_participant_counts;
create policy "activity_counts_public_read"
  on public.activity_participant_counts for select
  to anon, authenticated
  using (true);

-- SAFETY FLAGS (reporters can insert & view their own flags; never public)
drop policy if exists "safety_flags_insert_participant" on public.safety_flags;
create policy "safety_flags_insert_participant"
  on public.safety_flags for insert
  to authenticated
  with check (
    (select auth.uid()) = reporter_id
    and private.is_activity_participant(activity_id, (select auth.uid()))
  );

drop policy if exists "safety_flags_select_own" on public.safety_flags;
create policy "safety_flags_select_own"
  on public.safety_flags for select
  to authenticated
  using ((select auth.uid()) = reporter_id);

-- PUBLIC MOMENTS (published visible to all; unpublished visible only to participants)
drop policy if exists "public_moments_select" on public.public_moments;
create policy "public_moments_select"
  on public.public_moments for select
  to anon, authenticated
  using (
    is_published = true
    or private.is_activity_participant(activity_id, (select auth.uid()))
  );

drop policy if exists "public_moments_insert_participant" on public.public_moments;
create policy "public_moments_insert_participant"
  on public.public_moments for insert
  to authenticated
  with check (
    (select auth.uid()) = author_id
    and private.is_activity_participant(activity_id, (select auth.uid()))
  );

drop policy if exists "public_moments_update_consent" on public.public_moments;
create policy "public_moments_update_consent"
  on public.public_moments for update
  to authenticated
  using (private.is_activity_participant(activity_id, (select auth.uid())))
  with check (private.is_activity_participant(activity_id, (select auth.uid())));

-- BLOCKED USERS
drop policy if exists "blocked_users_select_own" on public.blocked_users;
create policy "blocked_users_select_own"
  on public.blocked_users for select
  to authenticated
  using ((select auth.uid()) = blocker_id);

drop policy if exists "blocked_users_insert_own" on public.blocked_users;
create policy "blocked_users_insert_own"
  on public.blocked_users for insert
  to authenticated
  with check ((select auth.uid()) = blocker_id and blocker_id <> blocked_id);

drop policy if exists "blocked_users_delete_own" on public.blocked_users;
create policy "blocked_users_delete_own"
  on public.blocked_users for delete
  to authenticated
  using ((select auth.uid()) = blocker_id);

-- CONTENT REPORTS
drop policy if exists "content_reports_insert_own" on public.content_reports;
create policy "content_reports_insert_own"
  on public.content_reports for insert
  to authenticated
  with check ((select auth.uid()) = reporter_id);

drop policy if exists "content_reports_select_own" on public.content_reports;
create policy "content_reports_select_own"
  on public.content_reports for select
  to authenticated
  using ((select auth.uid()) = reporter_id);

-- ============================================================================
-- 4. STORAGE BUCKETS & POLICIES
-- ============================================================================

-- Two strictly separated buckets:
--   1. safety-vault   (private, insert-only for check-in photos, auto-deleted after 48h unless flagged)
--   2. public-moments (public, optional mutual-consent reflections only)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('safety-vault', 'safety-vault', false, 5242880, array['image/jpeg']),
  ('public-moments', 'public-moments', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- SAFETY-VAULT: Strictly insert-only for authenticated activity participants at {activity_id}/{auth.uid()}.jpg.
-- No SELECT / UPDATE / DELETE policies are granted to anon or authenticated users.
drop policy if exists "safety_vault_insert_only" on storage.objects;
create policy "safety_vault_insert_only"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'safety-vault'
    and (storage.foldername(name))[1] is not null
    and name = ((storage.foldername(name))[1] || '/' || (select auth.uid())::text || '.jpg')
    and private.is_activity_participant(((storage.foldername(name))[1])::uuid, (select auth.uid()))
  );

-- PUBLIC-MOMENTS: Public read, authenticated participant upload
drop policy if exists "public_moments_storage_read" on storage.objects;
create policy "public_moments_storage_read"
  on storage.objects for select
  to public
  using (bucket_id = 'public-moments');

drop policy if exists "public_moments_storage_insert" on storage.objects;
create policy "public_moments_storage_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'public-moments'
    and (storage.foldername(name))[1] is not null
    and (storage.filename(name)) like ((select auth.uid())::text || '-%')
    and private.is_activity_participant(((storage.foldername(name))[1])::uuid, (select auth.uid()))
  );
