-- Private, preview-bound review of shared experiences; no historical notifications.
alter table public.public_moments add column content_revision uuid not null default gen_random_uuid();
alter table public.public_moments add column declined_by uuid[] not null default '{}';
alter table public.public_moments add constraint public_moments_declines_valid
  check(array_position(declined_by,null) is null and declined_by <@ participant_ids and not(declined_by && approved_by));

drop policy public_moments_select on public.public_moments;
create policy public_moments_select on public.public_moments for select
  using(is_published or (select auth.uid())=any(participant_ids));
-- Consent can only be changed by the locked, revision-checked RPCs below.
revoke update on public.public_moments from public,anon,authenticated;

create or replace function private.sync_public_moment_publication()
returns trigger language plpgsql security definer set search_path='' as $$
declare a public.activities%rowtype; uid uuid:=auth.uid(); ids uuid[];
begin
  -- Profile deletion removes references only, never grants publication or creates requests.
  if tg_op='UPDATE' and pg_trigger_depth()>1
    and (new.participant_ids is distinct from old.participant_ids or new.approved_by is distinct from old.approved_by or new.declined_by is distinct from old.declined_by)
    and (to_jsonb(new)-array['participant_ids','approved_by','declined_by'])=(to_jsonb(old)-array['participant_ids','approved_by','declined_by'])
    and new.participant_ids is not distinct from (select coalesce(array_agg(u.id order by u.n),'{}'::uuid[]) from unnest(old.participant_ids) with ordinality u(id,n) where exists(select 1 from public.profiles p where p.id=u.id))
    and new.approved_by is not distinct from (select coalesce(array_agg(u.id order by u.n),'{}'::uuid[]) from unnest(old.approved_by) with ordinality u(id,n) where exists(select 1 from public.profiles p where p.id=u.id))
    and new.declined_by is not distinct from (select coalesce(array_agg(u.id order by u.n),'{}'::uuid[]) from unnest(old.declined_by) with ordinality u(id,n) where exists(select 1 from public.profiles p where p.id=u.id)) then return new;
  end if;
  select * into a from public.activities where id=new.activity_id;
  if a.status is distinct from 'completed' then raise exception 'Complete the meetup before sharing its story'; end if;
  if new.photo_url is not null then raise exception 'Stories are text-only'; end if;
  new.reflection:=trim(new.reflection);
  if tg_op='INSERT' then
    select array_agg(user_id order by user_id) into ids from public.participants
      where activity_id=new.activity_id and status='checked_in' and met_confirmed_at is not null;
    if coalesce(cardinality(ids),0)<2 or uid is null or not(uid=any(ids)) or new.author_id<>uid then
      raise exception 'Only confirmed meetup participants can share a story' using errcode='42501';
    end if;
    new.participant_ids:=ids; new.approved_by:=array[uid]; new.declined_by:='{}';
    new.content_revision:=gen_random_uuid(); new.location_confirmed:=not a.is_phone_call;
  else
    if new.activity_id<>old.activity_id or new.author_id<>old.author_id or new.participant_ids is distinct from old.participant_ids
      or new.location_confirmed<>old.location_confirmed then raise exception 'Cannot change story participants or confirmation'; end if;
    if uid is null or not(uid=any(old.participant_ids)) then raise exception 'Only story participants can respond' using errcode='42501'; end if;
    new.content_revision:=old.content_revision;
    if new.reflection is distinct from old.reflection then
      if uid<>old.author_id or old.is_published then raise exception 'Only the author can edit an unpublished story' using errcode='42501'; end if;
      new.approved_by:=array[uid]; new.declined_by:='{}'; new.content_revision:=gen_random_uuid();
    elsif exists(select 1 from unnest(new.approved_by) u where u<>uid and not(u=any(old.approved_by)))
      or exists(select 1 from unnest(new.declined_by) u where u<>uid and not(u=any(old.declined_by)))
      or exists(select 1 from unnest(old.approved_by) u where u<>uid and not(u=any(new.approved_by)))
      or exists(select 1 from unnest(old.declined_by) u where u<>uid and not(u=any(new.declined_by))) then
      raise exception 'You can only change your own response' using errcode='42501';
    end if;
  end if;
  new.is_published:=cardinality(new.participant_ids)>=2 and new.approved_by @> new.participant_ids and cardinality(new.declined_by)=0;
  new.published_at:=case when new.is_published then coalesce(new.published_at,now()) else null end;
  return new;
end $$;
revoke all on function private.sync_public_moment_publication() from public,anon,authenticated;

create function private.respond_to_public_moment(p_moment_id uuid,p_expected_revision uuid,p_approve boolean)
returns public.public_moments language plpgsql security definer set search_path='' as $$
declare m public.public_moments%rowtype; uid uuid:=auth.uid();
begin
  select * into m from public.public_moments where id=p_moment_id for update;
  if not found or uid is null or not(uid=any(m.participant_ids)) then raise exception 'Only story participants can respond' using errcode='42501'; end if;
  if p_expected_revision is null or p_expected_revision<>m.content_revision then raise exception 'This post changed. Open it again before responding.' using errcode='40001'; end if;
  if exists(select 1 from public.blocked_users b join public.activities a on a.id=m.activity_id where
    (b.blocker_id=uid and b.blocked_id in(m.author_id,a.creator_id)) or (b.blocked_id=uid and b.blocker_id in(m.author_id,a.creator_id))) then
    raise exception 'This post is unavailable' using errcode='42501';
  end if;
  if m.is_published then
    if p_approve then return m; end if;
    raise exception 'This post has already been published' using errcode='22023';
  end if;
  if p_approve is null then raise exception 'Choose Approve or Decline' using errcode='22023'; end if;
  if cardinality(m.declined_by)>0 then
    if not p_approve and uid=any(m.declined_by) then return m; end if;
    raise exception 'This post was declined. The author must edit it before requesting approval again.' using errcode='22023';
  end if;
  update public.public_moments set
    approved_by=case when p_approve then (select array_agg(distinct x order by x) from unnest(array_append(m.approved_by,uid))x) else array_remove(m.approved_by,uid) end,
    declined_by=case when p_approve then array_remove(m.declined_by,uid) else (select array_agg(distinct x order by x) from unnest(array_append(m.declined_by,uid))x) end
    where id=m.id returning * into m;
  return m;
end $$;
revoke all on function private.respond_to_public_moment(uuid,uuid,boolean) from public,anon;
grant execute on function private.respond_to_public_moment(uuid,uuid,boolean) to authenticated;
create function public.approve_public_moment(p_moment_id uuid,p_expected_revision uuid)
returns public.public_moments language sql security invoker set search_path='' as $$ select private.respond_to_public_moment(p_moment_id,p_expected_revision,true); $$;
create function public.decline_public_moment(p_moment_id uuid,p_expected_revision uuid)
returns public.public_moments language sql security invoker set search_path='' as $$ select private.respond_to_public_moment(p_moment_id,p_expected_revision,false); $$;
revoke all on function public.approve_public_moment(uuid,uuid),public.decline_public_moment(uuid,uuid) from public,anon;
grant execute on function public.approve_public_moment(uuid,uuid),public.decline_public_moment(uuid,uuid) to authenticated;
-- Older clients must reopen the current preview in an updated app, not grant unbound consent.
create or replace function public.approve_public_moment(p_moment_id uuid)
returns public.public_moments language plpgsql security invoker set search_path='' as $$
begin raise exception 'Update the app and open this post before approving.' using errcode='40001'; end $$;
revoke all on function private.approve_moment_body(uuid) from public,anon,authenticated;

create function private.update_public_moment(p_moment_id uuid,p_reflection text,p_expected_revision uuid)
returns public.public_moments language plpgsql security definer set search_path='' as $$
declare m public.public_moments%rowtype;
begin
  select * into m from public.public_moments where id=p_moment_id for update;
  if not found or auth.uid() is null or auth.uid()<>m.author_id then raise exception 'Only the author can edit this post' using errcode='42501'; end if;
  if m.is_published then raise exception 'Published posts cannot be edited' using errcode='42501'; end if;
  if p_expected_revision is null or p_expected_revision<>m.content_revision then raise exception 'This post changed. Open it again before editing.' using errcode='40001'; end if;
  update public.public_moments set reflection=trim(p_reflection) where id=m.id returning * into m;
  return m;
end $$;
revoke all on function private.update_public_moment(uuid,text,uuid) from public,anon;
grant execute on function private.update_public_moment(uuid,text,uuid) to authenticated;
create function public.update_public_moment(p_moment_id uuid,p_reflection text,p_expected_revision uuid)
returns public.public_moments language sql security invoker set search_path='' as $$ select private.update_public_moment(p_moment_id,p_reflection,p_expected_revision); $$;
revoke all on function public.update_public_moment(uuid,text,uuid) from public,anon;
grant execute on function public.update_public_moment(uuid,text,uuid) to authenticated;

alter table public.activity_notifications drop constraint activity_notifications_kind_check;
alter table public.activity_notifications add constraint activity_notifications_kind_check
  check(kind in('comment','activity_updated','activity_liked','activity_joined','activity_created','post_published','post_approval_requested'));
alter table public.activity_notifications drop constraint activity_notifications_kind_fields;
alter table public.activity_notifications add constraint activity_notifications_kind_fields check(
  (kind='comment' and comment_id is not null and post_id is null and event_id is null and cardinality(change_fields)=0 and summary='') or
  (kind='activity_updated' and comment_id is null and post_id is null and event_id is not null and cardinality(change_fields)>0 and char_length(summary) between 1 and 500) or
  (kind in('activity_liked','activity_joined','activity_created') and comment_id is null and post_id is null and event_id is not null and cardinality(change_fields)=0 and char_length(summary) between 1 and 500) or
  (kind in('post_published','post_approval_requested') and comment_id is null and post_id is not null and event_id is not null and cardinality(change_fields)=0 and char_length(summary) between 1 and 500));
create unique index activity_notifications_post_approval_once_idx on public.activity_notifications(user_id,post_id,event_id) where kind='post_approval_requested';


create or replace function private.has_activity_interest(p_activity_id uuid,p_user_id uuid,p_kind text)
returns boolean language sql stable security definer set search_path='' as $$
  select case
    when p_kind in('activity_liked','activity_joined') then exists(select 1 from public.activities where id=p_activity_id and creator_id=p_user_id)
    when p_kind in('activity_created','post_published','post_approval_requested') then exists(select 1 from public.activities where id=p_activity_id)
    else exists(select 1 from public.participants where activity_id=p_activity_id and user_id=p_user_id and status in('joined','checked_in'))
      or (p_kind='activity_updated' and (exists(select 1 from public.activity_likes where activity_id=p_activity_id and user_id=p_user_id)
        or exists(select 1 from public.activity_comments where activity_id=p_activity_id and author_id=p_user_id))) end;
$$;
create or replace function private.activity_notification_allowed(p_recipient uuid,p_actor uuid,p_activity uuid,p_post uuid,p_kind text)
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
      when p_kind='post_approval_requested' then a.status='completed' and exists(select 1 from public.public_moments m
        where m.id=p_post and m.activity_id=a.id and m.author_id=p_actor and not m.is_published and cardinality(m.declined_by)=0
          and p_recipient=any(m.participant_ids) and not(p_recipient=any(m.approved_by)))
      when p_kind='post_published' then coalesce(pref.new_posts,true) and exists(select 1 from public.public_moments m
        where m.id=p_post and m.activity_id=a.id and m.author_id=p_actor and m.is_published)
      else false end
    from public.activities a join public.profiles recipient on recipient.id=p_recipient
    left join public.notification_preferences pref on pref.user_id=p_recipient where a.id=p_activity),false);
$$;

create function private.activity_notification_current(n public.activity_notifications)
returns boolean language sql stable security definer set search_path='' as $$
  select private.activity_notification_allowed(n.user_id,n.actor_id,n.activity_id,n.post_id,n.kind)
    and (n.kind<>'post_approval_requested' or exists(select 1 from public.public_moments m where m.id=n.post_id and m.content_revision=n.event_id));
$$;
revoke all on function private.activity_notification_current(public.activity_notifications) from public,anon,authenticated;
create or replace function private.receives_notification(p_notification public.activity_notifications)
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid()=p_notification.user_id and private.activity_notification_current(p_notification);
$$;
create or replace function private.suppress_ineligible_notifications(p_activity uuid default null,p_recipient uuid default null,p_actor uuid default null)
returns void language plpgsql security definer set search_path='' as $$
begin
  update private.activity_push_outbox q set state='skipped',lease_id=null
  from public.activity_notifications n where q.notification_id=n.id and q.state in('pending','sending')
    and (p_activity is null or n.activity_id=p_activity) and (p_recipient is null or n.user_id=p_recipient) and (p_actor is null or n.actor_id=p_actor)
    and (n.read_at is not null or not private.activity_notification_current(n));
  update public.activity_notifications n set read_at=clock_timestamp() where n.read_at is null
    and (p_activity is null or n.activity_id=p_activity) and (p_recipient is null or n.user_id=p_recipient) and (p_actor is null or n.actor_id=p_actor)
    and not private.activity_notification_current(n);
end $$;

create function private.notify_post_approval_requested()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and new.content_revision=old.content_revision then return new; end if;
  perform private.suppress_ineligible_notifications(new.activity_id,null,null);
  insert into public.activity_notifications(user_id,activity_id,post_id,actor_id,created_at,kind,summary,event_id)
  select recipient,new.activity_id,new.id,new.author_id,clock_timestamp(),'post_approval_requested','Review a shared experience.',new.content_revision
    from unnest(new.participant_ids)recipient
    where private.activity_notification_allowed(recipient,new.author_id,new.activity_id,new.id,'post_approval_requested')
    on conflict do nothing;
  return new;
end $$;
revoke all on function private.notify_post_approval_requested() from public,anon,authenticated;
create trigger notify_post_approval_requested after insert or update on public.public_moments
  for each row execute function private.notify_post_approval_requested();
drop trigger suppress_post_notifications on public.public_moments;
create trigger suppress_post_notifications after update on public.public_moments for each row
  when(old.is_published is distinct from new.is_published or old.content_revision is distinct from new.content_revision
    or old.approved_by is distinct from new.approved_by or old.declined_by is distinct from new.declined_by or old.participant_ids is distinct from new.participant_ids)
  execute function private.suppress_changed_notifications();
create function public.mark_post_approval_requests_read(p_post_id uuid,p_through_created_at timestamptz)
returns void language sql security invoker set search_path='' as $$
  update public.activity_notifications set read_at=clock_timestamp() where user_id=(select auth.uid()) and post_id=p_post_id
    and kind='post_approval_requested' and read_at is null and created_at<=p_through_created_at;
$$;
revoke all on function public.mark_post_approval_requests_read(uuid,timestamptz) from public,anon;
grant execute on function public.mark_post_approval_requests_read(uuid,timestamptz) to authenticated;
create or replace function private.claim_activity_push(p_platforms text[],p_limit integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service access required'; end if;
  update private.activity_push_outbox q set state='skipped',lease_id=null
  where q.state in('pending','sending') and q.available_at<=now() and not exists(
    select 1 from public.activity_notifications n join private.activity_push_devices d on d.id=q.device_id and d.user_id=q.recipient_id
    where n.id=q.notification_id and n.user_id=q.recipient_id and n.read_at is null
      and private.activity_notification_current(n));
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
      when 'post_approval_requested' then 'Review a shared experience'
      when 'post_published' then coalesce(p.display_name,'Someone')||' shared a new post.'
      else coalesce(p.display_name,'Someone')||': '||c.body end,200))), '[]'::jsonb) into result
  from claimed q join private.activity_push_devices d on d.id=q.device_id
    join public.activity_notifications n on n.id=q.notification_id join public.activities a on a.id=n.activity_id
    left join public.activity_comments c on c.id=n.comment_id join public.profiles p on p.id=n.actor_id;
  return result;
end $$;
create or replace function private.scrub_deleted_profile_story_references()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.public_moments m set
    participant_ids=(select coalesce(array_agg(u.id order by u.n),'{}'::uuid[])
      from unnest(m.participant_ids) with ordinality u(id,n) where exists(select 1 from public.profiles p where p.id=u.id)),
    approved_by=(select coalesce(array_agg(u.id order by u.n),'{}'::uuid[])
      from unnest(m.approved_by) with ordinality u(id,n) where exists(select 1 from public.profiles p where p.id=u.id)),
    declined_by=(select coalesce(array_agg(u.id order by u.n),'{}'::uuid[])
      from unnest(m.declined_by) with ordinality u(id,n) where exists(select 1 from public.profiles p where p.id=u.id))
  where (old.id=any(m.declined_by) or old.id=any(m.participant_ids) or old.id=any(m.approved_by))
    and exists(select 1 from public.activities a where a.id=m.activity_id)
    and exists(select 1 from public.profiles p where p.id=m.author_id);
  return old;
end $$;
