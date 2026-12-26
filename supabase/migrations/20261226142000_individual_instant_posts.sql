-- Switch Posts to individual, instantly published experiences (1 post per author per activity).
-- Backwards-compatible with in-review mobile builds: preserves legacy RPCs and existing unpublished drafts.

alter table public.public_moments drop constraint if exists public_moments_activity_id_key;
alter table public.public_moments drop constraint if exists public_moments_activity_author_key;
alter table public.public_moments
  add constraint public_moments_activity_author_key unique (activity_id, author_id);

create or replace function private.sync_public_moment_publication()
returns trigger language plpgsql security definer set search_path='' as $$
declare a public.activities%rowtype; uid uuid := auth.uid();
begin
  -- Profile deletion removes references only, never grants publication or creates requests.
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1
    and (new.participant_ids is distinct from old.participant_ids or new.approved_by is distinct from old.approved_by or new.declined_by is distinct from old.declined_by)
    and (to_jsonb(new) - array['participant_ids', 'approved_by', 'declined_by']) = (to_jsonb(old) - array['participant_ids', 'approved_by', 'declined_by'])
    and new.participant_ids is not distinct from (select coalesce(array_agg(u.id order by u.n), '{}'::uuid[]) from unnest(old.participant_ids) with ordinality u(id, n) where exists(select 1 from public.profiles p where p.id = u.id))
    and new.approved_by is not distinct from (select coalesce(array_agg(u.id order by u.n), '{}'::uuid[]) from unnest(old.approved_by) with ordinality u(id, n) where exists(select 1 from public.profiles p where p.id = u.id))
    and new.declined_by is not distinct from (select coalesce(array_agg(u.id order by u.n), '{}'::uuid[]) from unnest(old.declined_by) with ordinality u(id, n) where exists(select 1 from public.profiles p where p.id = u.id)) then
    return new;
  end if;

  if new.photo_url is not null then raise exception 'Stories are text-only'; end if;
  new.reflection := trim(new.reflection);

  select * into a from public.activities where id = new.activity_id;

  if tg_op = 'INSERT' then
    if a.id is null or a.deleted_at is not null or a.status = 'ended_early' then
      raise exception 'This activity is not available for posts';
    end if;
    if uid is null or new.author_id <> uid then
      raise exception 'Join or host this activity before sharing an experience' using errcode = '42501';
    end if;
    if not exists (
      select 1 from public.participants
      where activity_id = new.activity_id
        and user_id = uid
        and status in ('joined', 'checked_in')
    ) then
      raise exception 'Join or host this activity before sharing an experience' using errcode = '42501';
    end if;

    new.participant_ids := array[uid];
    new.approved_by := array[uid];
    new.declined_by := '{}'::uuid[];
    new.content_revision := gen_random_uuid();
    new.location_confirmed := exists (
      select 1 from public.participants
      where activity_id = new.activity_id
        and user_id = uid
        and met_confirmed_at is not null
    );
    new.is_published := true;
    new.published_at := coalesce(new.published_at, now());
  else
    if new.activity_id <> old.activity_id or new.author_id <> old.author_id then
      raise exception 'Cannot change post activity or author';
    end if;
    if uid is null or uid <> old.author_id then
      raise exception 'Only the author can edit this post' using errcode = '42501';
    end if;

    new.participant_ids := old.participant_ids;
    new.location_confirmed := old.location_confirmed;
    new.content_revision := old.content_revision;

    if new.reflection is distinct from old.reflection then
      new.content_revision := gen_random_uuid();
      new.approved_by := array[uid];
      new.declined_by := '{}'::uuid[];
    end if;

    new.is_published := true;
    new.published_at := coalesce(old.published_at, now());
  end if;

  return new;
end $$;
revoke all on function private.sync_public_moment_publication() from public, anon, authenticated;

drop trigger if exists notify_post_approval_requested on public.public_moments;
