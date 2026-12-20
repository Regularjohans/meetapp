-- Public activity conversations, with private, durable recipient notifications.
create table public.activity_comments (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index activity_comments_thread_idx on public.activity_comments(activity_id, created_at desc, id desc);
create index activity_comments_author_idx on public.activity_comments(author_id);

create table public.activity_comment_preferences (
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  muted boolean not null default false,
  primary key(activity_id,user_id)
);
create index activity_comment_preferences_user_idx on public.activity_comment_preferences(user_id);

create table public.activity_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  comment_id uuid not null references public.activity_comments(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null,
  read_at timestamptz,
  unique(user_id,comment_id)
);
create index activity_notifications_recipient_idx on public.activity_notifications(user_id,created_at desc);
create index activity_notifications_unread_idx on public.activity_notifications(user_id,activity_id,created_at) where read_at is null;
create index activity_notifications_comment_idx on public.activity_notifications(comment_id);
create index activity_notifications_activity_idx on public.activity_notifications(activity_id);
create index activity_notifications_actor_idx on public.activity_notifications(actor_id);

alter table public.activity_comments enable row level security;
alter table public.activity_comment_preferences enable row level security;
alter table public.activity_notifications enable row level security;
revoke all on public.activity_comments, public.activity_comment_preferences, public.activity_notifications from anon,authenticated;
grant select on public.activity_comments to authenticated;
grant insert(id,activity_id,author_id,body), update(body), delete on public.activity_comments to authenticated;
grant select,insert on public.activity_comment_preferences to authenticated;
grant update(muted) on public.activity_comment_preferences to authenticated;
grant select on public.activity_notifications to authenticated;
grant update(read_at) on public.activity_notifications to authenticated;
grant all on public.activity_comments,public.activity_comment_preferences,public.activity_notifications to service_role;

create policy comments_read_signed_in on public.activity_comments for select to authenticated using ((select auth.uid()) is not null);
create policy comments_insert_own on public.activity_comments for insert to authenticated with check ((select auth.uid())=author_id);
create policy comments_update_own on public.activity_comments for update to authenticated using ((select auth.uid())=author_id) with check ((select auth.uid())=author_id);
create policy comments_delete_own on public.activity_comments for delete to authenticated using ((select auth.uid())=author_id);

-- This private helper permits an own-membership lookup without exposing participant locations.
create function private.receives_activity_comments(p_activity_id uuid,p_user_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid()=p_user_id and exists(select 1 from public.participants
    where activity_id=p_activity_id and user_id=p_user_id and status in ('joined','checked_in'));
$$;
revoke all on function private.receives_activity_comments(uuid,uuid) from public,anon;
grant execute on function private.receives_activity_comments(uuid,uuid) to authenticated;
create policy comment_preferences_read_own on public.activity_comment_preferences for select to authenticated using ((select auth.uid())=user_id);
create policy comment_preferences_insert_own on public.activity_comment_preferences for insert to authenticated with check ((select auth.uid())=user_id and private.receives_activity_comments(activity_id,user_id));
create policy comment_preferences_update_own on public.activity_comment_preferences for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id and private.receives_activity_comments(activity_id,user_id));
create policy notifications_read_own on public.activity_notifications for select to authenticated
 using ((select auth.uid())=user_id and private.receives_activity_comments(activity_id,user_id));
create policy notifications_read_state_own on public.activity_notifications for update to authenticated
 using ((select auth.uid())=user_id and private.receives_activity_comments(activity_id,user_id))
 with check ((select auth.uid())=user_id and private.receives_activity_comments(activity_id,user_id));

create function private.guard_activity_comment()
returns trigger language plpgsql security definer set search_path='' as $$
declare normalized text;
begin
  if auth.uid() is not null and auth.uid()<>new.author_id then raise exception 'You can only write your own comments'; end if;
  if tg_op='UPDATE' then
    if new.id<>old.id or new.activity_id<>old.activity_id or new.author_id<>old.author_id or new.created_at<>old.created_at then
      raise exception 'Cannot reassign a comment';
    end if;
  else
    new.created_at:=clock_timestamp();
  end if;
  new.body:=btrim(new.body);
  new.updated_at:=case when tg_op='INSERT' then new.created_at else clock_timestamp() end;
  normalized:=regexp_replace(lower(new.body),'[^[:alnum:]]+',' ','g');
  if exists(select 1 from private.blocked_content_terms where (' '||normalized||' ') like '% '||term||' %') then
    raise exception 'This comment contains prohibited content. Please edit it.';
  end if;
  return new;
end $$;
revoke all on function private.guard_activity_comment() from public,anon,authenticated;
create trigger guard_activity_comment before insert or update on public.activity_comments for each row execute function private.guard_activity_comment();

-- A caller inserts only their comment. The server selects every eligible recipient atomically.
create function private.notify_activity_comment()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null and auth.uid()<>new.author_id then raise exception 'Invalid comment author'; end if;
  insert into public.activity_notifications(user_id,activity_id,comment_id,actor_id,created_at)
  select p.user_id,new.activity_id,new.id,new.author_id,new.created_at
  from public.participants p
  where p.activity_id=new.activity_id and p.status in ('joined','checked_in') and p.user_id<>new.author_id
    and not exists(select 1 from public.activity_comment_preferences pref where pref.activity_id=new.activity_id and pref.user_id=p.user_id and pref.muted)
    and not exists(select 1 from public.blocked_users b where (b.blocker_id=p.user_id and b.blocked_id=new.author_id) or (b.blocked_id=p.user_id and b.blocker_id=new.author_id))
  on conflict(user_id,comment_id) do nothing;
  return new;
end $$;
revoke all on function private.notify_activity_comment() from public,anon,authenticated;
create trigger notify_activity_comment after insert on public.activity_comments for each row execute function private.notify_activity_comment();

create function private.clear_left_comment_notifications()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status in ('left','walked_away') then
    delete from public.activity_notifications where activity_id=new.activity_id and user_id=new.user_id;
  end if;
  return new;
end $$;
revoke all on function private.clear_left_comment_notifications() from public,anon,authenticated;
create trigger clear_left_comment_notifications after update of status on public.participants for each row execute function private.clear_left_comment_notifications();

create function public.mark_activity_comments_read(p_activity_id uuid,p_through_created_at timestamptz)
returns void language sql security invoker set search_path='' as $$
  update public.activity_notifications set read_at=clock_timestamp()
  where user_id=(select auth.uid()) and activity_id=p_activity_id and read_at is null and created_at<=p_through_created_at;
$$;
revoke all on function public.mark_activity_comments_read(uuid,timestamptz) from public,anon;
grant execute on function public.mark_activity_comments_read(uuid,timestamptz) to authenticated;
create function public.set_activity_comment_muted(p_activity_id uuid,p_muted boolean)
returns void language sql security invoker set search_path='' as $$
  insert into public.activity_comment_preferences(activity_id,user_id,muted) values(p_activity_id,auth.uid(),p_muted)
  on conflict(activity_id,user_id) do update set muted=excluded.muted;
$$;
revoke all on function public.set_activity_comment_muted(uuid,boolean) from public,anon;
grant execute on function public.set_activity_comment_muted(uuid,boolean) to authenticated;

alter table public.content_reports drop constraint content_reports_target_type_check;
alter table public.content_reports add constraint content_reports_target_type_check check(target_type in ('activity','moment','user','comment'));
alter publication supabase_realtime add table public.activity_comments, public.activity_notifications;
