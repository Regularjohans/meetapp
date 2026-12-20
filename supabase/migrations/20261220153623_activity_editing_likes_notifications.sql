-- Host editing preserves meetup lifecycle; likes and comments are independent interests.
alter table public.activities
  add column description text not null default '' check (char_length(btrim(description))<=2000),
  add column updated_at timestamptz not null default clock_timestamp(),
  add column meeting_lat double precision,
  add column meeting_lng double precision,
  add constraint activities_meeting_pin_check check (
    (meeting_lat is null and meeting_lng is null) or
    (meeting_lat is not null and meeting_lng is not null and meeting_lat between -90 and 90 and meeting_lng between -180 and 180));

create table public.activity_likes (
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  primary key(activity_id,user_id)
);
create index activity_likes_user_idx on public.activity_likes(user_id,activity_id);
create index activity_comments_interest_idx on public.activity_comments(activity_id,author_id);
alter table public.activity_likes enable row level security;
revoke all on public.activity_likes from public,anon,authenticated;
grant select,delete on public.activity_likes to authenticated;
grant insert(activity_id,user_id) on public.activity_likes to authenticated;
grant all on public.activity_likes to service_role;
create policy activity_likes_read_signed_in on public.activity_likes for select to authenticated using ((select auth.uid()) is not null);
create policy activity_likes_insert_own on public.activity_likes for insert to authenticated with check ((select auth.uid())=user_id);
create policy activity_likes_delete_own on public.activity_likes for delete to authenticated using ((select auth.uid())=user_id);
create view public.activity_like_counts with (security_invoker=true) as
  select activity_id,count(*)::integer as like_count from public.activity_likes group by activity_id;
revoke all on public.activity_like_counts from public,anon;
grant select on public.activity_like_counts to authenticated,service_role;

-- Treat categories as a set in the established display order, keeping the legacy category column aligned.
create function private.canonical_activity_categories(p_categories text[],p_category text)
returns text[] language sql immutable set search_path='' as $$
  select coalesce(array_agg(c order by n),'{}'::text[]) from
    unnest(array['Walk','Phone Call','Sport','Music','Humane Help','Drink / Coffee','Other']) with ordinality as allowed(c,n)
    where c=any(case when coalesce(cardinality(p_categories),0)=0 then array[coalesce(p_category,'Other')] else p_categories end);
$$;
revoke all on function private.canonical_activity_categories(text[],text) from public,anon,authenticated;
create or replace function private.sync_activity_categories()
returns trigger language plpgsql security definer set search_path='' as $$
declare allowed text[]:=array['Walk','Phone Call','Sport','Music','Humane Help','Drink / Coffee','Other'];
begin
  if tg_op='UPDATE' then
    if new.categories is not distinct from old.categories and new.category is not distinct from old.category then
      if new.is_phone_call is distinct from old.is_phone_call and new.categories=array['Phone Call'] then new.is_phone_call:=true; end if;
      return new;
    end if;
    if new.categories is not distinct from old.categories and new.category is distinct from old.category then new.categories:=array[new.category]; end if;
  end if;
  if coalesce(cardinality(new.categories),0)=0 then new.categories:=array[new.category]; end if;
  if exists(select 1 from unnest(new.categories) c where c is null or not(c=any(allowed))) then
    raise exception 'Choose valid activity categories' using errcode='23514';
  end if;
  new.categories:=private.canonical_activity_categories(new.categories,new.category);
  if cardinality(new.categories)=0 then raise exception 'Choose at least one activity category' using errcode='23514'; end if;
  new.category:=new.categories[1];
  if new.categories=array['Phone Call'] then new.is_phone_call:=true; end if;
  return new;
end $$;
revoke all on function private.sync_activity_categories() from public,anon,authenticated;
-- Normalize before the existing meetup-type guard, so categories cannot bypass check-in integrity.
drop trigger trg_sync_activity_categories on public.activities;
create trigger trg_01_sync_activity_categories before insert or update on public.activities
  for each row execute function private.sync_activity_categories();

create function private.validate_activity_details()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' or new.title is distinct from old.title then new.title:=btrim(new.title); end if;
  if tg_op='INSERT' or new.description is distinct from old.description then new.description:=btrim(new.description); end if;
  if tg_op='INSERT' or new.city is distinct from old.city then
    new.city:=btrim(new.city);
    if new.city is null or char_length(new.city) not between 1 and 120 then raise exception 'City must be 1 to 120 characters' using errcode='23514'; end if;
  end if;
  if tg_op='INSERT' or new.meeting_spot is distinct from old.meeting_spot then
    new.meeting_spot:=nullif(btrim(new.meeting_spot),'');
    if char_length(new.meeting_spot)>300 then raise exception 'Meeting spot must be at most 300 characters' using errcode='23514'; end if;
  end if;
  if tg_op='UPDATE' and new.max_people<old.max_people and new.max_people<(
    select count(*) from public.participants where activity_id=old.id and status in ('joined','checked_in')) then
    raise exception 'Capacity cannot be smaller than the people already joined' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function private.validate_activity_details() from public,anon,authenticated;
create trigger trg_02_validate_activity_details before insert or update on public.activities
  for each row execute function private.validate_activity_details();

create or replace function private.check_public_content()
returns trigger language plpgsql security definer set search_path='' as $$
declare body text; payload jsonb:=to_jsonb(new);
begin
  body:=lower(concat_ws(' ',payload->>'display_name',payload->>'title',payload->>'description',payload->>'city',payload->>'home_city',payload->>'meeting_spot',payload->>'reflection'));
  body:=regexp_replace(body,'[^[:alnum:]]+',' ','g');
  if exists(select 1 from private.blocked_content_terms where (' '||body||' ') like '% '||term||' %') then
    raise exception 'This text contains prohibited content. Please edit it or contact regularjohans@gmail.com.';
  end if;
  return new;
end $$;
revoke all on function private.check_public_content() from public,anon,authenticated;
drop trigger trg_check_activity_content on public.activities;
create trigger trg_check_activity_content before insert or update of title,description,city,meeting_spot on public.activities
  for each row execute function private.check_public_content();

create or replace function private.guard_meetup_activity()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null then
    if new.is_phone_call is distinct from old.is_phone_call and exists(select 1 from public.participants
      where activity_id=old.id and checked_in_at is not null) then
      raise exception 'Cannot change the meetup type after check-in';
    end if;
    if new.id<>old.id or new.creator_id<>old.creator_id or new.created_at<>old.created_at then raise exception 'Cannot change activity identity'; end if;
    if auth.uid()<>old.creator_id and (to_jsonb(new)-array['status','started_at','completed_at','updated_at']) is distinct from
       (to_jsonb(old)-array['status','started_at','completed_at','updated_at']) then raise exception 'Only the host can edit meetup details'; end if;
    if new.status is distinct from old.status and new.status in ('active','completed','open')
      and current_setting('app.meetup_write',true) is distinct from '1' then
      raise exception 'Use the meetup confirmation and completion controls';
    end if;
  end if;
  if new.status in ('completed','ended_early') then delete from private.meetup_locations where activity_id=new.id; end if;
  return new;
end $$;
revoke all on function private.guard_meetup_activity() from public,anon,authenticated;

-- Only meaningful editable details form an update event; redundant legacy category is excluded.
create function private.activity_editable_details(p_activity public.activities)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('title',btrim(p_activity.title),'description',btrim(p_activity.description),
    'city',btrim(p_activity.city),'meeting_spot',nullif(btrim(p_activity.meeting_spot),''),
    'meeting_lat',p_activity.meeting_lat,'meeting_lng',p_activity.meeting_lng,
    'activity_date',p_activity.activity_date,'start_time',p_activity.start_time,'end_time',p_activity.end_time,
    'categories',private.canonical_activity_categories(p_activity.categories,p_activity.category),
    'is_phone_call',p_activity.is_phone_call,'max_people',p_activity.max_people);
$$;
revoke all on function private.activity_editable_details(public.activities) from public,anon,authenticated;
create function private.set_activity_revision()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then new.updated_at:=clock_timestamp();
  elsif private.activity_editable_details(new) is distinct from private.activity_editable_details(old) then
    new.updated_at:=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');
  else new.updated_at:=old.updated_at;
  end if;
  return new;
end $$;
revoke all on function private.set_activity_revision() from public,anon,authenticated;
create trigger trg_zz_activity_revision before insert or update on public.activities
  for each row execute function private.set_activity_revision();

create function public.update_activity(p_activity_id uuid,p_changes jsonb,p_expected_updated_at timestamptz default null)
returns public.activities language plpgsql security invoker set search_path='' as $$
declare current_activity public.activities; edited public.activities; item record;
  allowed text[]:=array['title','description','city','meeting_spot','meeting_lat','meeting_lng','activity_date','start_time','end_time','categories','category','is_phone_call','max_people'];
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
  if p_changes is null or jsonb_typeof(p_changes)<>'object' then raise exception 'Activity changes must be an object' using errcode='22023'; end if;
  for item in select key,value from jsonb_each(p_changes) loop
    if not(item.key=any(allowed)) then raise exception 'Cannot edit field: %',item.key using errcode='22023'; end if;
    if item.key in ('meeting_spot','meeting_lat','meeting_lng') and item.value='null'::jsonb then continue; end if;
    if (item.key='categories' and jsonb_typeof(item.value)<>'array')
      or (item.key in ('max_people','meeting_lat','meeting_lng') and jsonb_typeof(item.value)<>'number')
      or (item.key='is_phone_call' and jsonb_typeof(item.value)<>'boolean')
      or (item.key not in ('categories','max_people','is_phone_call','meeting_lat','meeting_lng') and jsonb_typeof(item.value)<>'string') then
      raise exception 'Invalid value for %',item.key using errcode='22023';
    end if;
    if item.key='categories' then
      if jsonb_array_length(item.value) not between 1 and 7 or exists(select 1 from jsonb_array_elements(item.value) v where jsonb_typeof(v)<>'string') then
        raise exception 'Choose 1 to 7 valid categories' using errcode='22023';
      end if;
    end if;
  end loop;
  select * into current_activity from public.activities where id=p_activity_id for update;
  if not found or current_activity.creator_id<>auth.uid() then raise exception 'Only the host can edit this activity' using errcode='42501'; end if;
  if p_expected_updated_at is not null and p_expected_updated_at is distinct from current_activity.updated_at then
    raise exception 'This activity changed. Reload it before saving.' using errcode='40001';
  end if;
  edited:=jsonb_populate_record(current_activity,p_changes);
  -- Explicit categories take precedence; category-only requests support older clients.
  if p_changes ? 'category' and not(p_changes ? 'categories') then edited.categories:=array[edited.category]; end if;
  update public.activities set title=edited.title,description=edited.description,city=edited.city,meeting_spot=edited.meeting_spot,
    meeting_lat=edited.meeting_lat,meeting_lng=edited.meeting_lng,
    activity_date=edited.activity_date,start_time=edited.start_time,end_time=edited.end_time,categories=edited.categories,
    category=edited.category,is_phone_call=edited.is_phone_call,max_people=edited.max_people
    where id=p_activity_id returning * into edited;
  return edited;
end $$;
revoke all on function public.update_activity(uuid,jsonb,timestamptz) from public,anon;
grant execute on function public.update_activity(uuid,jsonb,timestamptz) to authenticated;

alter table public.activity_notifications
  alter column comment_id drop not null,
  add column kind text not null default 'comment' check(kind in ('comment','activity_updated')),
  add column change_fields text[] not null default '{}',
  add column summary text not null default '',
  add column event_id uuid,
  add constraint activity_notifications_kind_fields check(
    (kind='comment' and comment_id is not null and event_id is null and cardinality(change_fields)=0 and summary='') or
    (kind='activity_updated' and comment_id is null and event_id is not null and cardinality(change_fields)>0 and char_length(summary) between 1 and 500));
create unique index activity_notifications_edit_event_idx on public.activity_notifications(user_id,event_id) where event_id is not null;

-- Internal eligibility is shared by atomic fanout, cleanup and the delivery worker.
create function private.has_activity_interest(p_activity_id uuid,p_user_id uuid,p_kind text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.participants where activity_id=p_activity_id and user_id=p_user_id and status in ('joined','checked_in'))
    or (p_kind='activity_updated' and (
      exists(select 1 from public.activity_likes where activity_id=p_activity_id and user_id=p_user_id)
      or exists(select 1 from public.activity_comments where activity_id=p_activity_id and author_id=p_user_id)));
$$;
revoke all on function private.has_activity_interest(uuid,uuid,text) from public,anon,authenticated;
create function private.receives_activity_notification(p_activity_id uuid,p_user_id uuid,p_kind text)
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid()=p_user_id and private.has_activity_interest(p_activity_id,p_user_id,p_kind);
$$;
revoke all on function private.receives_activity_notification(uuid,uuid,text) from public,anon;
grant execute on function private.receives_activity_notification(uuid,uuid,text) to authenticated;
drop policy notifications_read_own on public.activity_notifications;
drop policy notifications_read_state_own on public.activity_notifications;
create policy notifications_read_own on public.activity_notifications for select to authenticated
  using ((select auth.uid())=user_id and private.receives_activity_notification(activity_id,user_id,kind));
create policy notifications_read_state_own on public.activity_notifications for update to authenticated
  using ((select auth.uid())=user_id and private.receives_activity_notification(activity_id,user_id,kind))
  with check ((select auth.uid())=user_id and private.receives_activity_notification(activity_id,user_id,kind));
drop policy comment_preferences_insert_own on public.activity_comment_preferences;
drop policy comment_preferences_update_own on public.activity_comment_preferences;
create policy comment_preferences_insert_own on public.activity_comment_preferences for insert to authenticated with check ((select auth.uid())=user_id);
create policy comment_preferences_update_own on public.activity_comment_preferences for update to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create function private.notify_activity_update()
returns trigger language plpgsql security definer set search_path='' as $$
declare previous_details jsonb:=private.activity_editable_details(old);
  next_details jsonb:=private.activity_editable_details(new);
  changed text[]; update_summary text; batch_id uuid:=gen_random_uuid(); event_time timestamptz:=new.updated_at;
begin
  if previous_details=next_details then return new; end if;
  select array_agg(key order by key) into changed from jsonb_each(next_details) where value is distinct from previous_details->key;
  select 'Updated '||string_agg(label,', ' order by ordinal)||'.' into update_summary from (
    select label,min(ordinal) as ordinal from (values
      ('title','title',1),('description','description',2),('city','location',3),('meeting_spot','location',3),
      ('meeting_lat','location',3),('meeting_lng','location',3),
      ('activity_date','date',4),('start_time','time',5),('end_time','duration',6),('categories','categories',7),
      ('is_phone_call','meetup type',8),('max_people','capacity',9)) labels(field,label,ordinal)
      where field=any(changed) group by label) x;
  insert into public.activity_notifications(user_id,activity_id,actor_id,created_at,kind,change_fields,summary,event_id)
  select interested.user_id,new.id,new.creator_id,event_time,'activity_updated',changed,update_summary,batch_id from (
    select user_id from public.participants where activity_id=new.id and status in ('joined','checked_in')
    union select user_id from public.activity_likes where activity_id=new.id
    union select author_id from public.activity_comments where activity_id=new.id
  ) interested where interested.user_id<>coalesce(auth.uid(),new.creator_id) and interested.user_id<>new.creator_id
    and not exists(select 1 from public.activity_comment_preferences p where p.activity_id=new.id and p.user_id=interested.user_id and p.muted)
    and not exists(select 1 from public.blocked_users b where
      (b.blocker_id=interested.user_id and b.blocked_id=new.creator_id) or (b.blocker_id=new.creator_id and b.blocked_id=interested.user_id))
  on conflict do nothing;
  return new;
end $$;
revoke all on function private.notify_activity_update() from public,anon,authenticated;
create trigger notify_activity_update after update on public.activities for each row execute function private.notify_activity_update();

create or replace function private.clear_left_comment_notifications()
returns trigger language plpgsql security definer set search_path='' as $$
declare activity uuid; recipient uuid;
begin
  if tg_op='DELETE' then activity:=old.activity_id; recipient:=old.user_id;
  elsif new.status in ('left','walked_away') then activity:=new.activity_id; recipient:=new.user_id;
  else return new; end if;
  delete from public.activity_notifications where activity_id=activity and user_id=recipient
    and not private.has_activity_interest(activity,recipient,kind);
  return case when tg_op='DELETE' then old else new end;
end $$;
revoke all on function private.clear_left_comment_notifications() from public,anon,authenticated;
create trigger clear_deleted_participant_notifications after delete on public.participants
  for each row execute function private.clear_left_comment_notifications();
create function private.clear_unfollowed_activity_notifications()
returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid;
begin
  if tg_table_name='activity_comments' then recipient:=old.author_id; else recipient:=old.user_id; end if;
  delete from public.activity_notifications where activity_id=old.activity_id and user_id=recipient and kind='activity_updated'
    and not private.has_activity_interest(old.activity_id,recipient,'activity_updated');
  return old;
end $$;
revoke all on function private.clear_unfollowed_activity_notifications() from public,anon,authenticated;
create trigger clear_unliked_activity_notifications after delete on public.activity_likes
  for each row execute function private.clear_unfollowed_activity_notifications();
create trigger clear_uncommented_activity_notifications after delete on public.activity_comments
  for each row execute function private.clear_unfollowed_activity_notifications();

create or replace function public.mark_activity_comments_read(p_activity_id uuid,p_through_created_at timestamptz)
returns void language sql security invoker set search_path='' as $$
  update public.activity_notifications set read_at=clock_timestamp()
  where user_id=(select auth.uid()) and activity_id=p_activity_id and kind='comment' and read_at is null and created_at<=p_through_created_at;
$$;
create function public.mark_activity_updates_read(p_activity_id uuid,p_through_created_at timestamptz)
returns void language sql security invoker set search_path='' as $$
  update public.activity_notifications set read_at=clock_timestamp()
  where user_id=(select auth.uid()) and activity_id=p_activity_id and kind='activity_updated' and read_at is null and created_at<=p_through_created_at;
$$;
revoke all on function public.mark_activity_updates_read(uuid,timestamptz) from public,anon;
grant execute on function public.mark_activity_updates_read(uuid,timestamptz) to authenticated;

-- Backward-compatible payload keys; edit rows need no comment join or active membership.
create or replace function private.claim_activity_push(p_platforms text[],p_limit integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service access required'; end if;
  update private.activity_push_outbox q set state='skipped',lease_id=null
  where q.state in ('pending','sending') and q.available_at<=now() and not exists(
    select 1 from public.activity_notifications n
    join private.activity_push_devices d on d.id=q.device_id and d.user_id=q.recipient_id
    where n.id=q.notification_id and n.user_id=q.recipient_id and n.read_at is null
      and private.has_activity_interest(n.activity_id,n.user_id,n.kind)
      and not exists(select 1 from public.activity_comment_preferences m where m.activity_id=n.activity_id and m.user_id=n.user_id and m.muted)
      and not exists(select 1 from public.blocked_users b where (b.blocker_id=n.user_id and b.blocked_id=n.actor_id) or (b.blocker_id=n.actor_id and b.blocked_id=n.user_id))
  );
  update private.activity_push_outbox set state='failed',lease_id=null,last_error='DELIVERY_RETRIES_EXHAUSTED'
    where state='sending' and available_at<=now() and attempts>=8;
  with candidates as (
    select q.id from private.activity_push_outbox q join private.activity_push_devices d on d.id=q.device_id
    where q.state in ('pending','sending') and q.available_at<=now() and q.attempts<8 and d.platform=any(p_platforms)
    order by q.available_at,q.id for update of q skip locked limit least(greatest(p_limit,1),100)
  ), claimed as (
    update private.activity_push_outbox q set state='sending',attempts=attempts+1,lease_id=gen_random_uuid(),available_at=now()+interval '2 minutes'
    from candidates c where q.id=c.id returning q.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('delivery_id',q.id,'lease_id',q.lease_id,'notification_id',n.id,
    'platform',d.platform,'token',d.token,'activity_id',n.activity_id,'title',a.title,'kind',n.kind,
    'body',left(case when n.kind='activity_updated' then coalesce(p.display_name,'The host')||': '||n.summary
      else coalesce(p.display_name,'Someone')||': '||c.body end,200))), '[]'::jsonb) into result
  from claimed q join private.activity_push_devices d on d.id=q.device_id
    join public.activity_notifications n on n.id=q.notification_id
    join public.activities a on a.id=n.activity_id left join public.activity_comments c on c.id=n.comment_id
    join public.profiles p on p.id=n.actor_id;
  return result;
end $$;
revoke all on function private.claim_activity_push(text[],integer) from public,anon,authenticated;
grant execute on function private.claim_activity_push(text[],integer) to service_role;

alter publication supabase_realtime add table public.activity_likes;
