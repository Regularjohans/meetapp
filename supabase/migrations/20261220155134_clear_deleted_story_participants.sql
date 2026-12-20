-- Account deletion must also remove UUID references held in shared-story arrays.
-- Keep other authors' content and existing publication decisions unchanged.
create or replace function private.sync_public_moment_publication()
returns trigger language plpgsql security definer set search_path='' as $$
declare a public.activities%rowtype; uid uuid:=auth.uid(); ids uuid[];
begin
  -- A profile-delete trigger may remove only references to profiles that no longer exist.
  -- A direct client update has trigger depth 1 and cannot use this maintenance path.
  -- Content, author/activity, confirmation and publication fields must be identical.
  if tg_op='UPDATE' and pg_trigger_depth()>1
    and (new.participant_ids is distinct from old.participant_ids or new.approved_by is distinct from old.approved_by)
    and (to_jsonb(new)-array['participant_ids','approved_by'])=(to_jsonb(old)-array['participant_ids','approved_by'])
    and new.participant_ids is not distinct from (
      select coalesce(array_agg(u.id order by u.n),'{}'::uuid[]) from unnest(old.participant_ids) with ordinality u(id,n)
      where exists(select 1 from public.profiles p where p.id=u.id))
    and new.approved_by is not distinct from (
      select coalesce(array_agg(u.id order by u.n),'{}'::uuid[]) from unnest(old.approved_by) with ordinality u(id,n)
      where exists(select 1 from public.profiles p where p.id=u.id)) then
    return new;
  end if;
  select * into a from public.activities where id=new.activity_id;
  if a.status is distinct from 'completed' then raise exception 'Complete the meetup before sharing its story'; end if;
  if new.photo_url is not null then raise exception 'Stories are text-only'; end if;
  if tg_op='INSERT' then
    select array_agg(user_id order by user_id) into ids from public.participants
      where activity_id=new.activity_id and status='checked_in' and met_confirmed_at is not null;
    if coalesce(cardinality(ids),0)<2 or uid is null or not(uid=any(ids)) or new.author_id<>uid then
      raise exception 'Only confirmed meetup participants can share a story';
    end if;
    new.participant_ids:=ids; new.approved_by:=array[uid]; new.location_confirmed:=not a.is_phone_call;
  else
    if new.activity_id<>old.activity_id or new.author_id<>old.author_id or
      new.participant_ids is distinct from old.participant_ids or new.location_confirmed<>old.location_confirmed then
      raise exception 'Cannot change story participants or confirmation';
    end if;
    if uid is null or not(uid=any(old.participant_ids)) then raise exception 'Only story participants can approve'; end if;
    if new.reflection is distinct from old.reflection then
      if uid<>old.author_id or old.is_published then raise exception 'Only the author can edit an unpublished story'; end if;
      new.approved_by:=array[uid];
    elsif exists(select 1 from unnest(new.approved_by) u where u<>uid and not(u=any(old.approved_by))) then
      raise exception 'You can only give your own approval';
    end if;
  end if;
  new.is_published:=cardinality(new.participant_ids)>=2 and new.approved_by @> new.participant_ids;
  new.published_at:=case when new.is_published then coalesce(new.published_at,now()) else null end;
  return new;
end $$;
revoke all on function private.sync_public_moment_publication() from public,anon,authenticated;

create function private.scrub_deleted_profile_story_references()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.public_moments m set
    participant_ids=(select coalesce(array_agg(u.id order by u.n),'{}'::uuid[])
      from unnest(m.participant_ids) with ordinality u(id,n) where exists(select 1 from public.profiles p where p.id=u.id)),
    approved_by=(select coalesce(array_agg(u.id order by u.n),'{}'::uuid[])
      from unnest(m.approved_by) with ordinality u(id,n) where exists(select 1 from public.profiles p where p.id=u.id))
  where old.id=any(m.participant_ids) or old.id=any(m.approved_by);
  return old;
end $$;
revoke all on function private.scrub_deleted_profile_story_references() from public,anon,authenticated;
create trigger scrub_deleted_profile_story_references after delete on public.profiles
  for each row execute function private.scrub_deleted_profile_story_references();
