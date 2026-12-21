-- Keep the source row for independent shared posts and their consent history.
-- Activity/Meetup lists exclude deleted_at; deleting a post remains author-only.
alter table public.activities add column deleted_at timestamptz;

-- Direct hard deletion would cascade other authors' posts. Use the guarded RPC.
revoke delete on public.activities from public, anon, authenticated;

create function private.guard_activity_deletion()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.deleted_at is not null then raise exception 'New activities cannot be deleted' using errcode='42501'; end if;
  else
    if old.deleted_at is not null then raise exception 'This activity has been deleted' using errcode='42501'; end if;
    if new.deleted_at is distinct from old.deleted_at and
      (auth.uid() is null or auth.uid()<>old.creator_id or current_setting('app.activity_delete',true) is distinct from '1') then
      raise exception 'Only the host can delete this activity' using errcode='42501';
    end if;
  end if;
  return new;
end $$;
revoke all on function private.guard_activity_deletion() from public,anon,authenticated;
create trigger trg_00_guard_activity_deletion before insert or update on public.activities
  for each row execute function private.guard_activity_deletion();

-- Lock against deletion so a stale screen cannot add participation or content
-- after the activity is removed. Existing posts remain editable/approvable.
create function private.require_available_activity()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.activities where id=new.activity_id and deleted_at is null for share;
  if not found then raise exception 'This activity has been deleted' using errcode='42501'; end if;
  return new;
end $$;
revoke all on function private.require_available_activity() from public,anon,authenticated;
create trigger trg_00_require_available_activity before insert or update on public.participants
  for each row execute function private.require_available_activity();
create trigger trg_00_require_available_activity before insert or update on public.activity_comments
  for each row execute function private.require_available_activity();
create trigger trg_00_require_available_activity before insert on public.activity_likes
  for each row execute function private.require_available_activity();
create trigger trg_00_require_available_activity before insert on public.public_moments
  for each row execute function private.require_available_activity();

create function private.delete_activity(p_activity_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.activities%rowtype; uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'Sign in to delete your activity' using errcode='42501'; end if;
  select * into a from public.activities where id=p_activity_id for update;
  if not found or a.creator_id<>uid then raise exception 'Activity unavailable, or you are not its host' using errcode='42501'; end if;
  -- A retry after a lost response is harmless, and cannot expose another host's row.
  if a.deleted_at is not null then return jsonb_build_object('id',a.id); end if;
  perform set_config('app.activity_delete','1',true);
  update public.activities set deleted_at=clock_timestamp() where id=a.id;
  perform set_config('app.activity_delete','',true);
  delete from public.activity_comments where activity_id=a.id;
  delete from public.activity_likes where activity_id=a.id;
  delete from public.activity_notifications where activity_id=a.id and post_id is null;
  delete from private.meetup_locations where activity_id=a.id;
  return jsonb_build_object('id',a.id);
end $$;
revoke all on function private.delete_activity(uuid) from public,anon;
grant execute on function private.delete_activity(uuid) to authenticated;

create function public.delete_activity(p_activity_id uuid)
returns jsonb language sql security invoker set search_path='' as $$
  select private.delete_activity(p_activity_id);
$$;
revoke all on function public.delete_activity(uuid) from public,anon;
grant execute on function public.delete_activity(uuid) to authenticated;
