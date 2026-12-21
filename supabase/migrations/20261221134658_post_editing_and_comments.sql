-- Author edits withdraw a published post until the revised text is approved again.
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
      if uid<>old.author_id then raise exception 'Only the author can edit this post' using errcode='42501'; end if;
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

create or replace function private.update_public_moment(p_moment_id uuid,p_reflection text,p_expected_revision uuid)
returns public.public_moments language plpgsql security definer set search_path='' as $$
declare m public.public_moments%rowtype;
begin
  select * into m from public.public_moments where id=p_moment_id for update;
  if not found or auth.uid() is null or auth.uid()<>m.author_id then raise exception 'Only the author can edit this post' using errcode='42501'; end if;
  if p_expected_revision is null or p_expected_revision<>m.content_revision then raise exception 'This post changed. Open it again before editing.' using errcode='40001'; end if;
  update public.public_moments set reflection=trim(p_reflection) where id=m.id returning * into m;
  return m;
end $$;
revoke all on function private.update_public_moment(uuid,text,uuid) from public,anon;
grant execute on function private.update_public_moment(uuid,text,uuid) to authenticated;

-- Public conversation belongs to its post; edits hide it until reapproval, removal cascades.
create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.public_moments(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check(char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index post_comments_thread_idx on public.post_comments(post_id,created_at desc,id desc);
create index post_comments_author_idx on public.post_comments(author_id);
alter table public.post_comments enable row level security;
revoke all on public.post_comments from public,anon,authenticated;
grant select,delete on public.post_comments to authenticated;
grant insert(id,post_id,author_id,body) on public.post_comments to authenticated;
grant all on public.post_comments to service_role;

-- A definer predicate checks both directions of blocking, including blocks hidden by RLS.
create function private.can_read_post_comment(p_post_id uuid,p_comment_author uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists(
    select 1 from public.public_moments m join public.activities a on a.id=m.activity_id
    where m.id=p_post_id and m.is_published and not exists(
      select 1 from public.blocked_users b where
        (b.blocker_id=auth.uid() and b.blocked_id in(m.author_id,a.creator_id,p_comment_author)) or
        (b.blocked_id=auth.uid() and b.blocker_id in(m.author_id,a.creator_id,p_comment_author))
    )
  );
$$;
revoke all on function private.can_read_post_comment(uuid,uuid) from public,anon;
grant execute on function private.can_read_post_comment(uuid,uuid) to authenticated;
create policy post_comments_read on public.post_comments for select to authenticated
  using(private.can_read_post_comment(post_id,author_id));
create policy post_comments_insert_own on public.post_comments for insert to authenticated
  with check((select auth.uid())=author_id and private.can_read_post_comment(post_id,author_id));
create policy post_comments_delete_own on public.post_comments for delete to authenticated
  using((select auth.uid())=author_id);

create function private.guard_post_comment()
returns trigger language plpgsql security definer set search_path='' as $$
declare normalized text;
begin
  if auth.uid() is null or auth.uid()<>new.author_id then raise exception 'You can only write your own comments' using errcode='42501'; end if;
  -- Serialize with post edits/removal: a comment cannot be inserted into a withdrawn draft.
  perform 1 from public.public_moments where id=new.post_id and is_published for share;
  if not found then raise exception 'This post is unavailable' using errcode='42501'; end if;
  if not private.can_read_post_comment(new.post_id,new.author_id) then raise exception 'This post is unavailable' using errcode='42501'; end if;
  new.body:=btrim(new.body);
  new.created_at:=clock_timestamp(); new.updated_at:=new.created_at;
  normalized:=regexp_replace(lower(new.body),'[^[:alnum:]]+',' ','g');
  if exists(select 1 from private.blocked_content_terms where (' '||normalized||' ') like '% '||term||' %') then
    raise exception 'This comment contains prohibited content. Please edit it.';
  end if;
  return new;
end $$;
revoke all on function private.guard_post_comment() from public,anon,authenticated;
create trigger guard_post_comment before insert on public.post_comments for each row execute function private.guard_post_comment();

alter table public.content_reports drop constraint content_reports_target_type_check;
alter table public.content_reports add constraint content_reports_target_type_check
  check(target_type in('activity','moment','user','comment','post_comment'));
