-- Additive web cancellation. Keep the existing ended_early lifecycle for submitted
-- Android 23/iOS 24 clients; the ordinary host comment carries their explanation.
alter table public.activities
  add column cancelled_at timestamptz,
  add column cancellation_message text,
  add column cancellation_comment_id uuid,
  add constraint activities_cancellation_metadata check (
    (cancelled_at is null and cancellation_message is null and cancellation_comment_id is null)
    or (cancelled_at is not null and cancellation_message is not null
      and cancellation_comment_id is not null and status = 'ended_early'
      and completed_at is not null and char_length(cancellation_message) <= 1000)
  );

create function public.guard_activity_cancellation()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.cancelled_at is not null or new.cancellation_message is not null or new.cancellation_comment_id is not null then
      raise exception using errcode = '42501', message = 'Use Cancel activity to cancel a plan.';
    end if;
    return new;
  end if;
  if old.cancelled_at is not null and (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
    raise exception using errcode = '42501', message = 'Cancelled activities stay in participant history. Create a new plan instead.';
  end if;
  if row(new.cancelled_at, new.cancellation_message, new.cancellation_comment_id)
      is distinct from row(old.cancelled_at, old.cancellation_message, old.cancellation_comment_id) then
    if current_setting('app.activity_cancel', true) is distinct from '1'
      or auth.uid() is null or auth.uid() <> old.creator_id
      or old.status <> 'open' or new.status <> 'ended_early' then
      raise exception using errcode = '42501', message = 'Only the host can cancel an upcoming activity.';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_activity_cancellation() from public, anon, authenticated;
create trigger trg_00_guard_activity_cancellation before insert or update on public.activities
for each row execute function public.guard_activity_cancellation();

-- Keep the cancellation notice consistent with the retained explanation. Actual
-- account deletion can still cascade through the ordinary ownership relations.
create function public.guard_cancellation_comment()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  if exists (select 1 from public.activities a where a.id = old.activity_id
      and a.cancellation_comment_id = old.id) then
    raise exception using errcode = '42501', message = 'The cancellation notice stays with the activity.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.guard_cancellation_comment() from public, anon, authenticated;
create trigger trg_00_guard_cancellation_comment before update or delete on public.activity_comments
for each row execute function public.guard_cancellation_comment();

create function private.cancel_activity(p_activity_id uuid, p_message text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_activity public.activities%rowtype;
  v_message text := btrim(coalesce(p_message, ''));
  v_comment uuid := gen_random_uuid();
  v_now timestamptz := clock_timestamp();
  v_previous_flag text := current_setting('app.activity_cancel', true);
begin
  if v_user is null then
    raise exception using errcode = '42501', message = 'Sign in to cancel your activity.';
  end if;
  select * into v_activity from public.activities where id = p_activity_id for update;
  if not found or v_activity.deleted_at is not null or v_activity.creator_id <> v_user then
    raise exception using errcode = '42501', message = 'Only the host can cancel this activity.';
  end if;
  if v_activity.cancelled_at is not null then
    return jsonb_build_object('id', v_activity.id, 'status', v_activity.status,
      'cancelled_at', v_activity.cancelled_at, 'cancellation_message', v_activity.cancellation_message,
      'cancellation_comment_id', v_activity.cancellation_comment_id);
  end if;
  if v_activity.status <> 'open' then
    raise exception using errcode = '22023', message = 'Only an upcoming activity can be cancelled.';
  end if;
  if char_length(v_message) > 1000 then
    raise exception using errcode = '22023', message = 'Keep your message to 1,000 characters or fewer.';
  end if;
  perform set_config('app.activity_cancel', '1', true);
  update public.activities set status = 'ended_early', completed_at = v_now,
    cancelled_at = v_now, cancellation_message = v_message, cancellation_comment_id = v_comment
    where id = p_activity_id;
  perform set_config('app.activity_cancel', coalesce(v_previous_flag, ''), true);
  -- Existing comment validation, moderation, notification preferences, blocks,
  -- mute rules and push outbox all run inside this same atomic transaction.
  insert into public.activity_comments(id, activity_id, author_id, body)
  values(v_comment, p_activity_id, v_user,
    'Activity cancelled by the host.' || case when v_message = '' then '' else E'\n\n' || v_message end);
  return jsonb_build_object('id', p_activity_id, 'status', 'ended_early',
    'cancelled_at', v_now, 'cancellation_message', v_message, 'cancellation_comment_id', v_comment);
end;
$$;
revoke all on function private.cancel_activity(uuid, text) from public, anon, authenticated;
grant execute on function private.cancel_activity(uuid, text) to authenticated;

create function public.cancel_activity(p_activity_id uuid, p_message text default '')
returns jsonb language sql security invoker set search_path = '' as $$
  select private.cancel_activity(p_activity_id, p_message);
$$;
revoke all on function public.cancel_activity(uuid, text) from public, anon, authenticated;
grant execute on function public.cancel_activity(uuid, text) to authenticated;
