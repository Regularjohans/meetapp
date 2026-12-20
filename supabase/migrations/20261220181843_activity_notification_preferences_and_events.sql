-- Default-on account preferences and future activity/post/host events. No historical fanout.
create table public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  enabled boolean not null default true,
  new_activities boolean not null default true,
  new_posts boolean not null default true,
  activity_categories text[] not null default '{}' check(cardinality(activity_categories)<=80 and array_position(activity_categories,null) is null)
);
alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from public,anon,authenticated;
grant select,insert on public.notification_preferences to authenticated;
grant update(enabled,new_activities,new_posts,activity_categories) on public.notification_preferences to authenticated;
grant all on public.notification_preferences to service_role;
create policy notification_preferences_read_own on public.notification_preferences for select to authenticated using((select auth.uid())=user_id);
create policy notification_preferences_insert_own on public.notification_preferences for insert to authenticated with check((select auth.uid())=user_id);
create policy notification_preferences_update_own on public.notification_preferences for update to authenticated
  using((select auth.uid())=user_id) with check((select auth.uid())=user_id);

create function private.validate_notification_preferences()
returns trigger language plpgsql security definer set search_path='' as $$
declare canonical text[];
begin
  if auth.uid() is not null and auth.uid()<>new.user_id then raise exception 'Only your notification settings can be changed' using errcode='42501'; end if;
  if tg_op='UPDATE' and new.user_id<>old.user_id then raise exception 'Cannot reassign notification settings' using errcode='42501'; end if;
  if new.activity_categories is null or cardinality(new.activity_categories)>80 or array_position(new.activity_categories,null) is not null then
    raise exception 'Choose valid notification categories' using errcode='22023';
  end if;
  if cardinality(new.activity_categories)=0 then return new; end if;
  canonical:=private.canonical_activity_categories(new.activity_categories,null);
  if not(new.activity_categories <@ canonical) then raise exception 'Choose predefined notification categories' using errcode='22023'; end if;
  new.activity_categories:=canonical;
  return new;
end $$;
revoke all on function private.validate_notification_preferences() from public,anon,authenticated;
create trigger validate_notification_preferences before insert or update on public.notification_preferences
  for each row execute function private.validate_notification_preferences();

create function public.get_notification_preferences()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
  select to_jsonb(p)-'user_id' into result from public.notification_preferences p where user_id=auth.uid();
  return coalesce(result,'{"enabled":true,"new_activities":true,"new_posts":true,"activity_categories":[]}'::jsonb);
end $$;
create function public.set_notification_preferences(p_enabled boolean,p_new_activities boolean,p_new_posts boolean,p_activity_categories text[])
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result public.notification_preferences;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
  insert into public.notification_preferences(user_id,enabled,new_activities,new_posts,activity_categories)
  values(auth.uid(),p_enabled,p_new_activities,p_new_posts,p_activity_categories)
  on conflict(user_id) do update set enabled=excluded.enabled,new_activities=excluded.new_activities,
    new_posts=excluded.new_posts,activity_categories=excluded.activity_categories returning * into result;
  return to_jsonb(result)-'user_id';
end $$;
revoke all on function public.get_notification_preferences(),public.set_notification_preferences(boolean,boolean,boolean,text[]) from public,anon;
grant execute on function public.get_notification_preferences(),public.set_notification_preferences(boolean,boolean,boolean,text[]) to authenticated;

alter table public.activity_notifications add column post_id uuid references public.public_moments(id) on delete cascade;
create index activity_notifications_post_idx on public.activity_notifications(post_id) where post_id is not null;
alter table public.activity_notifications drop constraint activity_notifications_kind_check;
alter table public.activity_notifications add constraint activity_notifications_kind_check
  check(kind in('comment','activity_updated','activity_liked','activity_joined','activity_created','post_published'));
alter table public.activity_notifications drop constraint activity_notifications_kind_fields;
alter table public.activity_notifications add constraint activity_notifications_kind_fields check(
  (kind='comment' and comment_id is not null and post_id is null and event_id is null and cardinality(change_fields)=0 and summary='') or
  (kind='activity_updated' and comment_id is null and post_id is null and event_id is not null and cardinality(change_fields)>0 and char_length(summary) between 1 and 500) or
  (kind in('activity_liked','activity_joined','activity_created') and comment_id is null and post_id is null and event_id is not null and cardinality(change_fields)=0 and char_length(summary) between 1 and 500) or
  (kind='post_published' and comment_id is null and post_id is not null and event_id is not null and cardinality(change_fields)=0 and char_length(summary) between 1 and 500));
-- Retained rows prevent unlike/re-like and leave/rejoin from generating repeated host alerts.
create unique index activity_notifications_host_once_idx on public.activity_notifications(user_id,activity_id,actor_id,kind)
  where kind in('activity_liked','activity_joined');
create unique index activity_notifications_discovery_once_idx on public.activity_notifications(user_id,activity_id)
  where kind='activity_created';
create unique index activity_notifications_post_once_idx on public.activity_notifications(user_id,post_id)
  where kind='post_published';

create or replace function private.has_activity_interest(p_activity_id uuid,p_user_id uuid,p_kind text)
returns boolean language sql stable security definer set search_path='' as $$
  select case
    when p_kind in('activity_liked','activity_joined') then exists(select 1 from public.activities where id=p_activity_id and creator_id=p_user_id)
    when p_kind in('activity_created','post_published') then exists(select 1 from public.activities where id=p_activity_id)
    else exists(select 1 from public.participants where activity_id=p_activity_id and user_id=p_user_id and status in('joined','checked_in'))
      or (p_kind='activity_updated' and (exists(select 1 from public.activity_likes where activity_id=p_activity_id and user_id=p_user_id)
        or exists(select 1 from public.activity_comments where activity_id=p_activity_id and author_id=p_user_id))) end;
$$;
revoke all on function private.has_activity_interest(uuid,uuid,text) from public,anon,authenticated;

-- One internal predicate is used for fanout, row visibility and delivery-time cancellation.
create function private.activity_notification_allowed(p_recipient uuid,p_actor uuid,p_activity uuid,p_post uuid,p_kind text)
returns boolean language sql stable security definer set search_path='' as $$
  select coalesce((select p_recipient<>p_actor and coalesce(pref.enabled,true)
    and not exists(select 1 from public.activity_comment_preferences m where m.activity_id=a.id and m.user_id=p_recipient and m.muted)
    and not exists(select 1 from public.blocked_users b where
      (b.blocker_id=p_recipient and b.blocked_id in(p_actor,a.creator_id)) or (b.blocked_id=p_recipient and b.blocker_id in(p_actor,a.creator_id)))
    and case
      when p_kind in('comment','activity_updated') then private.has_activity_interest(a.id,p_recipient,p_kind)
      when p_kind='activity_liked' then a.creator_id=p_recipient and a.status<>'ended_early'
        and exists(select 1 from public.activity_likes l where l.activity_id=a.id and l.user_id=p_actor)
      when p_kind='activity_joined' then a.creator_id=p_recipient and a.status<>'ended_early'
        and exists(select 1 from public.participants p where p.activity_id=a.id and p.user_id=p_actor and p.status in('joined','checked_in'))
      when p_kind='activity_created' then a.creator_id=p_actor and a.status in('open','active') and coalesce(pref.new_activities,true)
        and (coalesce(cardinality(pref.activity_categories),0)=0 or pref.activity_categories && a.categories)
      when p_kind='post_published' then coalesce(pref.new_posts,true) and exists(select 1 from public.public_moments m
        where m.id=p_post and m.activity_id=a.id and m.author_id=p_actor and m.is_published)
      else false end
    from public.activities a join public.profiles recipient on recipient.id=p_recipient
    left join public.notification_preferences pref on pref.user_id=p_recipient where a.id=p_activity),false);
$$;
revoke all on function private.activity_notification_allowed(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
create function private.receives_notification(p_notification public.activity_notifications)
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid()=p_notification.user_id and private.activity_notification_allowed(
    p_notification.user_id,p_notification.actor_id,p_notification.activity_id,p_notification.post_id,p_notification.kind);
$$;
revoke all on function private.receives_notification(public.activity_notifications) from public,anon;
grant execute on function private.receives_notification(public.activity_notifications) to authenticated;
drop policy notifications_read_own on public.activity_notifications;
drop policy notifications_read_state_own on public.activity_notifications;
create policy notifications_read_own on public.activity_notifications for select to authenticated
  using((select auth.uid())=user_id and private.receives_notification(activity_notifications));
create policy notifications_read_state_own on public.activity_notifications for update to authenticated
  using((select auth.uid())=user_id and private.receives_notification(activity_notifications))
  with check((select auth.uid())=user_id and private.receives_notification(activity_notifications));

create function private.notify_host_engagement()
returns trigger language plpgsql security definer set search_path='' as $$
declare host_id uuid; event_kind text; event_summary text;
begin
  if tg_table_name='participants' then
    if new.status not in('joined','checked_in') then return new; end if;
    if tg_op='UPDATE' and old.status in('joined','checked_in') then return new; end if;
    event_kind:='activity_joined'; event_summary:='Joined your activity.';
  else event_kind:='activity_liked'; event_summary:='Liked your activity.'; end if;
  select creator_id into host_id from public.activities where id=new.activity_id;
  if private.activity_notification_allowed(host_id,new.user_id,new.activity_id,null,event_kind) then
    insert into public.activity_notifications(user_id,activity_id,actor_id,created_at,kind,summary,event_id)
    values(host_id,new.activity_id,new.user_id,clock_timestamp(),event_kind,event_summary,gen_random_uuid()) on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function private.notify_host_engagement() from public,anon,authenticated;
create trigger notify_activity_like after insert on public.activity_likes for each row execute function private.notify_host_engagement();
create trigger notify_activity_join after insert or update of status on public.participants for each row execute function private.notify_host_engagement();

create function private.notify_activity_created()
returns trigger language plpgsql security definer set search_path='' as $$
declare batch_id uuid:=gen_random_uuid(); event_time timestamptz:=clock_timestamp();
begin
  insert into public.activity_notifications(user_id,activity_id,actor_id,created_at,kind,summary,event_id)
  select p.id,new.id,new.creator_id,event_time,'activity_created','Posted a new activity.',batch_id from public.profiles p
  where private.activity_notification_allowed(p.id,new.creator_id,new.id,null,'activity_created') on conflict do nothing;
  return new;
end $$;
revoke all on function private.notify_activity_created() from public,anon,authenticated;
create trigger notify_activity_created after insert on public.activities for each row execute function private.notify_activity_created();

create function private.notify_post_published()
returns trigger language plpgsql security definer set search_path='' as $$
declare batch_id uuid:=gen_random_uuid(); event_time timestamptz:=clock_timestamp();
begin
  if not new.is_published then return new; end if;
  if tg_op='UPDATE' and old.is_published then return new; end if;
  insert into public.activity_notifications(user_id,activity_id,post_id,actor_id,created_at,kind,summary,event_id)
  select p.id,new.activity_id,new.id,new.author_id,event_time,'post_published','Shared a new post.',batch_id from public.profiles p
  where private.activity_notification_allowed(p.id,new.author_id,new.activity_id,new.id,'post_published') on conflict do nothing;
  return new;
end $$;
revoke all on function private.notify_post_published() from public,anon,authenticated;
create trigger notify_post_published after insert or update on public.public_moments for each row execute function private.notify_post_published();

-- Consume newly ineligible notices and queued jobs immediately; toggling back on never replays them.
create function private.suppress_ineligible_notifications(p_activity uuid default null,p_recipient uuid default null,p_actor uuid default null)
returns void language plpgsql security definer set search_path='' as $$
begin
  update private.activity_push_outbox q set state='skipped',lease_id=null
  from public.activity_notifications n where q.notification_id=n.id and q.state in('pending','sending')
    and (p_activity is null or n.activity_id=p_activity) and (p_recipient is null or n.user_id=p_recipient) and (p_actor is null or n.actor_id=p_actor)
    and (n.read_at is not null or not private.activity_notification_allowed(n.user_id,n.actor_id,n.activity_id,n.post_id,n.kind));
  update public.activity_notifications n set read_at=clock_timestamp() where n.read_at is null
    and (p_activity is null or n.activity_id=p_activity) and (p_recipient is null or n.user_id=p_recipient) and (p_actor is null or n.actor_id=p_actor)
    and not private.activity_notification_allowed(n.user_id,n.actor_id,n.activity_id,n.post_id,n.kind);
end $$;
revoke all on function private.suppress_ineligible_notifications(uuid,uuid,uuid) from public,anon,authenticated;
create function private.suppress_changed_notifications()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='notification_preferences' then perform private.suppress_ineligible_notifications(null,new.user_id,null);
  elsif tg_table_name='activity_comment_preferences' then perform private.suppress_ineligible_notifications(new.activity_id,new.user_id,null);
  elsif tg_table_name='blocked_users' then
    perform private.suppress_ineligible_notifications(null,new.blocker_id,null);
    perform private.suppress_ineligible_notifications(null,new.blocked_id,null);
  elsif tg_table_name='activities' then perform private.suppress_ineligible_notifications(new.id,null,null);
  elsif tg_table_name='public_moments' then perform private.suppress_ineligible_notifications(new.activity_id,null,null);
  elsif tg_op='DELETE' then perform private.suppress_ineligible_notifications(old.activity_id,null,old.user_id);
  else perform private.suppress_ineligible_notifications(new.activity_id,null,new.user_id); end if;
  return case when tg_op='DELETE' then old else new end;
end $$;
revoke all on function private.suppress_changed_notifications() from public,anon,authenticated;
create trigger suppress_preference_notifications after insert or update on public.notification_preferences for each row execute function private.suppress_changed_notifications();
create trigger suppress_muted_notifications after insert or update on public.activity_comment_preferences for each row execute function private.suppress_changed_notifications();
create trigger suppress_blocked_notifications after insert on public.blocked_users for each row execute function private.suppress_changed_notifications();
create trigger suppress_activity_notifications after update on public.activities for each row
  when(old.status is distinct from new.status or old.categories is distinct from new.categories) execute function private.suppress_changed_notifications();
create trigger suppress_post_notifications after update on public.public_moments for each row
  when(old.is_published is distinct from new.is_published) execute function private.suppress_changed_notifications();
create trigger suppress_unliked_host_notifications after delete on public.activity_likes for each row execute function private.suppress_changed_notifications();
create trigger suppress_left_host_notifications after delete or update of status on public.participants for each row execute function private.suppress_changed_notifications();

create function public.mark_activity_engagement_read(p_activity_id uuid,p_through_created_at timestamptz)
returns void language sql security invoker set search_path='' as $$
  update public.activity_notifications set read_at=clock_timestamp() where user_id=(select auth.uid()) and activity_id=p_activity_id
    and kind in('activity_liked','activity_joined') and read_at is null and created_at<=p_through_created_at;
$$;
create function public.mark_activity_discovery_read(p_activity_id uuid,p_through_created_at timestamptz)
returns void language sql security invoker set search_path='' as $$
  update public.activity_notifications set read_at=clock_timestamp() where user_id=(select auth.uid()) and activity_id=p_activity_id
    and kind='activity_created' and read_at is null and created_at<=p_through_created_at;
$$;
create function public.mark_post_notifications_read(p_post_id uuid,p_through_created_at timestamptz)
returns void language sql security invoker set search_path='' as $$
  update public.activity_notifications set read_at=clock_timestamp() where user_id=(select auth.uid()) and post_id=p_post_id
    and kind='post_published' and read_at is null and created_at<=p_through_created_at;
$$;
revoke all on function public.mark_activity_engagement_read(uuid,timestamptz),public.mark_activity_discovery_read(uuid,timestamptz),public.mark_post_notifications_read(uuid,timestamptz) from public,anon;
grant execute on function public.mark_activity_engagement_read(uuid,timestamptz),public.mark_activity_discovery_read(uuid,timestamptz),public.mark_post_notifications_read(uuid,timestamptz) to authenticated;

-- Existing comment/edit recipient sets now also respect the account master switch.
create or replace function private.notify_activity_comment()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null and auth.uid()<>new.author_id then raise exception 'Invalid comment author'; end if;
  insert into public.activity_notifications(user_id,activity_id,comment_id,actor_id,created_at)
  select p.user_id,new.activity_id,new.id,new.author_id,new.created_at
  from public.participants p
  where p.activity_id=new.activity_id and private.activity_notification_allowed(p.user_id,new.author_id,new.activity_id,null,'comment')
  on conflict(user_id,comment_id) do nothing;
  return new;
end $$;
create or replace function private.notify_activity_update()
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
  ) interested where private.activity_notification_allowed(interested.user_id,new.creator_id,new.id,null,'activity_updated')
  on conflict do nothing;
  return new;
end $$;

create or replace function private.claim_activity_push(p_platforms text[],p_limit integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service access required'; end if;
  update private.activity_push_outbox q set state='skipped',lease_id=null
  where q.state in('pending','sending') and q.available_at<=now() and not exists(
    select 1 from public.activity_notifications n join private.activity_push_devices d on d.id=q.device_id and d.user_id=q.recipient_id
    where n.id=q.notification_id and n.user_id=q.recipient_id and n.read_at is null
      and private.activity_notification_allowed(n.user_id,n.actor_id,n.activity_id,n.post_id,n.kind));
  update private.activity_push_outbox set state='failed',lease_id=null,last_error='DELIVERY_RETRIES_EXHAUSTED'
    where state='sending' and available_at<=now() and attempts>=8;
  with candidates as (
    select q.id from private.activity_push_outbox q join private.activity_push_devices d on d.id=q.device_id
    where q.state in('pending','sending') and q.available_at<=now() and q.attempts<8 and d.platform=any(p_platforms)
    order by q.available_at,q.id for update of q skip locked limit least(greatest(p_limit,1),100)
  ), claimed as (
    update private.activity_push_outbox q set state='sending',attempts=attempts+1,lease_id=gen_random_uuid(),available_at=now()+interval '2 minutes'
    from candidates c where q.id=c.id returning q.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('delivery_id',q.id,'lease_id',q.lease_id,'notification_id',n.id,
    'platform',d.platform,'token',d.token,'activity_id',n.activity_id,'post_id',n.post_id,'title',a.title,'kind',n.kind,
    'body',left(case n.kind
      when 'activity_updated' then coalesce(p.display_name,'The host')||': '||n.summary
      when 'activity_liked' then coalesce(p.display_name,'Someone')||' liked your activity.'
      when 'activity_joined' then coalesce(p.display_name,'Someone')||' joined your activity.'
      when 'activity_created' then coalesce(p.display_name,'Someone')||' posted a new activity.'
      when 'post_published' then coalesce(p.display_name,'Someone')||' shared a new post.'
      else coalesce(p.display_name,'Someone')||': '||c.body end,200))), '[]'::jsonb) into result
  from claimed q join private.activity_push_devices d on d.id=q.device_id
    join public.activity_notifications n on n.id=q.notification_id join public.activities a on a.id=n.activity_id
    left join public.activity_comments c on c.id=n.comment_id join public.profiles p on p.id=n.actor_id;
  return result;
end $$;
revoke all on function private.claim_activity_push(text[],integer) from public,anon,authenticated;
grant execute on function private.claim_activity_push(text[],integer) to service_role;

-- During profile deletion, dependent stories may still await their own FK cascade.
-- Scrub surviving shared stories only; updating doomed rows can fail their FK check.
create or replace function private.scrub_deleted_profile_story_references()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.public_moments m set
    participant_ids=(select coalesce(array_agg(u.id order by u.n),'{}'::uuid[])
      from unnest(m.participant_ids) with ordinality u(id,n) where exists(select 1 from public.profiles p where p.id=u.id)),
    approved_by=(select coalesce(array_agg(u.id order by u.n),'{}'::uuid[])
      from unnest(m.approved_by) with ordinality u(id,n) where exists(select 1 from public.profiles p where p.id=u.id))
  where (old.id=any(m.participant_ids) or old.id=any(m.approved_by))
    and exists(select 1 from public.activities a where a.id=m.activity_id)
    and exists(select 1 from public.profiles p where p.id=m.author_id);
  return old;
end $$;
revoke all on function private.scrub_deleted_profile_story_references() from public,anon,authenticated;
