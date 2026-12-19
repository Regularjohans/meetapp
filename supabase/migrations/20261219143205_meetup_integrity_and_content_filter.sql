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
    if exists(select 1 from public.blocked_users b join public.participants p on p.activity_id=new.activity_id
      where p.status in ('joined','checked_in') and
      ((b.blocker_id=new.user_id and b.blocked_id=p.user_id) or (b.blocked_id=new.user_id and b.blocker_id=p.user_id))) then
      raise exception 'You cannot join a meetup with a blocked participant';
    end if;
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
create or replace function private.guard_meetup_activity()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null then
    if (new.is_phone_call is distinct from old.is_phone_call) and exists(select 1 from public.participants
      where activity_id=old.id and checked_in_at is not null) then
      raise exception 'Cannot change the meetup type after check-in';
    end if;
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

-- A small server-side filter complements reporting and human moderation.
-- Never filter reports: users must be able to describe abuse in their own words.
create table if not exists private.blocked_content_terms(term text primary key);
alter table private.blocked_content_terms enable row level security;
revoke all on private.blocked_content_terms from public,anon,authenticated;
insert into private.blocked_content_terms(term) values
 ('child porn'),('child pornography'),('rape you'),('kill yourself'),
 ('nigger'),('niggers'),('faggot'),('faggots'),('heil hitler'),('sieg heil'),('pornography'),('sex for money')
on conflict do nothing;
create or replace function private.check_public_content()
returns trigger language plpgsql security definer set search_path='' as $$
declare body text; payload jsonb:=to_jsonb(new);
begin
 body:=lower(concat_ws(' ',payload->>'display_name',payload->>'title',payload->>'city',payload->>'home_city',payload->>'meeting_spot',payload->>'reflection'));
 body:=regexp_replace(body,'[^[:alnum:]]+',' ','g');
 if exists(select 1 from private.blocked_content_terms where (' '||body||' ') like '% '||term||' %') then
   raise exception 'This text contains prohibited content. Please edit it or contact regularjohans@gmail.com.';
 end if;
 return new;
end $$;
revoke all on function private.check_public_content() from public,anon,authenticated;
create trigger trg_check_profile_content before insert or update of display_name,home_city on public.profiles
 for each row execute function private.check_public_content();
create trigger trg_check_activity_content before insert or update of title,city,meeting_spot on public.activities
 for each row execute function private.check_public_content();
create trigger trg_check_story_content before insert or update of reflection on public.public_moments
 for each row execute function private.check_public_content();
