-- Photo-free meetup confirmation. Coordinates are transient and never exposed.
alter table public.participants add column if not exists met_confirmed_at timestamptz;
alter table public.public_moments add column if not exists participant_ids uuid[] not null default '{}';
alter table public.public_moments add column if not exists location_confirmed boolean not null default false;
alter table public.public_moments drop constraint if exists public_moments_reflection_check;
alter table public.public_moments add constraint public_moments_reflection_check
  check (char_length(trim(reflection)) between 1 and 1000);
grant select (met_confirmed_at) on public.participants to authenticated;

create table if not exists private.meetup_locations (
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy double precision not null check (accuracy > 0 and accuracy <= 100),
  received_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);
alter table private.meetup_locations enable row level security;
revoke all on private.meetup_locations from public, anon, authenticated;
create index if not exists meetup_locations_expiry_idx on private.meetup_locations(received_at);

create or replace function private.guard_meetup_participant()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.activities%rowtype; n integer;
begin
  select * into a from public.activities where id=new.activity_id for update;
  if not found then raise exception 'Meetup not found'; end if;
  if tg_op='UPDATE' and (new.user_id<>old.user_id or new.activity_id<>old.activity_id) then
    raise exception 'Cannot reassign a participant';
  end if;
  new.role := case when new.user_id=a.creator_id then 'host' else 'guest' end;
  if auth.uid() is not null and current_setting('app.meetup_write',true) is distinct from '1' then
    if tg_op='INSERT' then
      if new.status <> 'joined' or new.met_confirmed_at is not null or new.checked_in_at is not null then
        raise exception 'Use the meetup confirmation button';
      end if;
    else
      if (new.status='checked_in' and old.status<>'checked_in') or
        new.met_confirmed_at is distinct from old.met_confirmed_at or
        new.checked_in_at is distinct from old.checked_in_at then
        raise exception 'Use the meetup confirmation button';
      end if;
    end if;
    if new.checkin_lat is not null or new.checkin_lng is not null or new.checkin_photo_path is not null then
      raise exception 'Update the app: photos are no longer used for check-in';
    end if;
  end if;
  if tg_op='INSERT' or (old.status in ('left','walked_away') and new.status='joined') then
    if a.status<>'open' then raise exception 'This meetup is no longer open'; end if;
    select count(*) into n from public.participants where activity_id=new.activity_id and status in ('joined','checked_in');
    if n>=a.max_people then raise exception 'This meetup is full'; end if;
  end if;
  if new.status in ('left','walked_away') then
    delete from private.meetup_locations where activity_id=new.activity_id and user_id=new.user_id;
    new.met_confirmed_at:=null; new.checked_in_at:=null;
  end if;
  return new;
end $$;
revoke all on function private.guard_meetup_participant() from public, anon, authenticated;
drop trigger if exists trg_guard_participant_write on public.participants;
drop trigger if exists trg_guard_meetup_participant on public.participants;
create trigger trg_guard_meetup_participant before insert or update on public.participants
for each row execute function private.guard_meetup_participant();

create or replace function private.confirm_meetup_body(
 p_activity_id uuid, p_lat double precision, p_lng double precision,
 p_accuracy double precision, p_captured_at timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); a public.activities%rowtype; matched uuid[]; already timestamptz;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select * into a from public.activities where id=p_activity_id for update;
  if not found or a.status not in ('open','active') then raise exception 'This meetup is not open for check-in'; end if;
  select met_confirmed_at into already from public.participants
    where activity_id=p_activity_id and user_id=uid and status in ('joined','checked_in');
  if not found then raise exception 'Join this meetup first'; end if;
  if already is not null then return jsonb_build_object('confirmed',true); end if;
  if exists(select 1 from public.blocked_users b join public.participants p on p.activity_id=p_activity_id
    where p.status in ('joined','checked_in') and
    ((b.blocker_id=uid and b.blocked_id=p.user_id) or (b.blocked_id=uid and b.blocker_id=p.user_id))) then
    raise exception 'You cannot confirm a meetup with a blocked participant';
  end if;
  perform set_config('app.meetup_write','1',true);
  if not a.is_phone_call then
    if p_lat is null or p_lng is null or p_accuracy is null or p_captured_at is null or
      not(p_lat between -90 and 90) or not(p_lng between -180 and 180) or
      not(p_accuracy > 0 and p_accuracy <= 100) or
      p_captured_at < now()-interval '2 minutes' or p_captured_at > now()+interval '30 seconds' then
      raise exception 'A fresh, accurate location is needed. Allow precise location and try again outdoors or near a window.';
    end if;
    insert into private.meetup_locations(activity_id,user_id,lat,lng,accuracy,received_at)
      values(p_activity_id,uid,p_lat,p_lng,p_accuracy,now())
      on conflict(activity_id,user_id) do update set lat=excluded.lat,lng=excluded.lng,
      accuracy=excluded.accuracy,received_at=excluded.received_at;
    select array_agg(l.user_id) into matched from private.meetup_locations l
      join public.participants p on p.activity_id=l.activity_id and p.user_id=l.user_id
      where l.activity_id=p_activity_id and l.user_id<>uid and l.received_at>=now()-interval '10 minutes'
        and p.status='checked_in'
        and 6371000 * acos(least(1.0,greatest(-1.0,
          sin(radians(p_lat))*sin(radians(l.lat)) +
          cos(radians(p_lat))*cos(radians(l.lat))*cos(radians(p_lng-l.lng))))) <= 200;
  else
    select array_agg(user_id) into matched from public.participants where activity_id=p_activity_id
      and user_id<>uid and status='checked_in' and checked_in_at>=now()-interval '10 minutes';
  end if;
  update public.participants set checked_in_at=now(),status='checked_in'
    where activity_id=p_activity_id and user_id=uid;
  if coalesce(cardinality(matched),0)>0 then
    update public.participants set met_confirmed_at=coalesce(met_confirmed_at,now())
      where activity_id=p_activity_id and user_id=any(array_append(matched,uid));
    update public.activities set status='active',started_at=coalesce(started_at,now()) where id=p_activity_id;
  end if;
  return jsonb_build_object('confirmed',coalesce(cardinality(matched),0)>0);
end $$;
revoke all on function private.confirm_meetup_body(uuid,double precision,double precision,double precision,timestamptz) from public,anon;
grant execute on function private.confirm_meetup_body(uuid,double precision,double precision,double precision,timestamptz) to authenticated;
create or replace function public.confirm_meetup(p_activity_id uuid,p_lat double precision default null,
 p_lng double precision default null,p_accuracy double precision default null,p_captured_at timestamptz default null)
returns jsonb language sql security invoker set search_path='' as $$
 select private.confirm_meetup_body(p_activity_id,p_lat,p_lng,p_accuracy,p_captured_at);
$$;
revoke all on function public.confirm_meetup(uuid,double precision,double precision,double precision,timestamptz) from public,anon;
grant execute on function public.confirm_meetup(uuid,double precision,double precision,double precision,timestamptz) to authenticated;

create or replace function private.guard_meetup_activity()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null then
    if new.creator_id<>old.creator_id then raise exception 'Cannot change meetup creator'; end if;
    if auth.uid()<>old.creator_id and (to_jsonb(new)-array['status','started_at','completed_at']) is distinct from
       (to_jsonb(old)-array['status','started_at','completed_at']) then raise exception 'Only the host can edit meetup details'; end if;
    if new.status is distinct from old.status and new.status in ('active','completed','open')
      and current_setting('app.meetup_write',true) is distinct from '1' then
      raise exception 'Use the meetup confirmation and completion controls';
    end if;
  end if;
  if new.status in ('completed','ended_early') then
    delete from private.meetup_locations where activity_id=new.id;
  end if;
  return new;
end $$;
revoke all on function private.guard_meetup_activity() from public,anon,authenticated;
drop trigger if exists trg_guard_activity_update on public.activities;
drop trigger if exists trg_guard_meetup_activity on public.activities;
create trigger trg_guard_meetup_activity before update on public.activities for each row execute function private.guard_meetup_activity();

create or replace function public.complete_activity(p_activity_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare s text;
begin
  if auth.uid() is null or not exists(select 1 from public.participants where activity_id=p_activity_id
    and user_id=auth.uid() and met_confirmed_at is not null and status='checked_in') then
    raise exception 'Confirm the meetup together before completing it';
  end if;
  select status into s from public.activities where id=p_activity_id for update;
  if s='completed' then return; end if;
  if s is distinct from 'active' then raise exception 'Only an active meetup can be completed'; end if;
  perform set_config('app.meetup_write','1',true);
  perform set_config('app.allow_completed_increment','1',true);
  update public.activities set status='completed',completed_at=now() where id=p_activity_id;
  update public.profiles set completed_count=completed_count+1,updated_at=now() where id in
    (select user_id from public.participants where activity_id=p_activity_id and status='checked_in' and met_confirmed_at is not null);
end $$;
revoke all on function public.complete_activity(uuid) from public,anon;
grant execute on function public.complete_activity(uuid) to authenticated;

create or replace function private.sync_public_moment_publication()
returns trigger language plpgsql security definer set search_path='' as $$
declare a public.activities%rowtype; uid uuid:=auth.uid(); ids uuid[];
begin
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

create or replace function private.approve_moment_body(p_moment_id uuid)
returns public.public_moments language plpgsql security definer set search_path='' as $$
declare m public.public_moments%rowtype; uid uuid:=auth.uid();
begin
  select * into m from public.public_moments where id=p_moment_id for update;
  if not found or uid is null or not(uid=any(m.participant_ids)) then raise exception 'Only story participants can approve'; end if;
  update public.public_moments set approved_by=(select array_agg(distinct x) from unnest(array_append(m.approved_by,uid)) x)
    where id=p_moment_id returning * into m;
  return m;
end $$;
revoke all on function private.approve_moment_body(uuid) from public,anon;
grant execute on function private.approve_moment_body(uuid) to authenticated;
create or replace function public.approve_public_moment(p_moment_id uuid)
returns public.public_moments language sql security invoker set search_path='' as $$ select private.approve_moment_body(p_moment_id); $$;
revoke all on function public.approve_public_moment(uuid) from public,anon;
grant execute on function public.approve_public_moment(uuid) to authenticated;

-- Retire all photo upload paths, including those used by older app versions.
drop policy if exists safety_vault_insert_only on storage.objects;
drop policy if exists public_moments_storage_insert on storage.objects;
-- Retire the paused photo scheduler; no stored photos existed during verification.
select cron.alter_job(jobid,active:=false) from cron.job where jobname='wannajoin-safety-vault-cleanup';
create or replace function private.expire_meetup_locations()
returns void language sql security definer set search_path='' as $$
 delete from private.meetup_locations where received_at < now()-interval '10 minutes';
$$;
revoke all on function private.expire_meetup_locations() from public,anon,authenticated;
select cron.schedule('wannajoin-expire-meetup-locations','*/5 * * * *','select private.expire_meetup_locations();');
