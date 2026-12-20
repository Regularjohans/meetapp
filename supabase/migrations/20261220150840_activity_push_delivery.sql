-- Native devices and a per-device outbox; no tokens or delivery controls are client-readable.
grant usage on schema private to authenticated, service_role;
create table private.activity_push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check(platform in ('android','ios')),
  token text not null check(char_length(token) between 32 and 4096),
  updated_at timestamptz not null default now(),
  unique(platform,token)
);
create index activity_push_devices_user_idx on private.activity_push_devices(user_id);
alter table private.activity_push_devices enable row level security;
revoke all on private.activity_push_devices from public, anon, authenticated;

create table private.activity_push_outbox (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.activity_notifications(id) on delete cascade,
  device_id uuid not null references private.activity_push_devices(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  state text not null default 'pending' check(state in ('pending','sending','sent','skipped','failed')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  lease_id uuid,
  last_error text,
  unique(notification_id,device_id)
);
create index activity_push_outbox_pending_idx on private.activity_push_outbox(available_at) where state in ('pending','sending');
create index activity_push_outbox_device_idx on private.activity_push_outbox(device_id);
create index activity_push_outbox_recipient_idx on private.activity_push_outbox(recipient_id);
alter table private.activity_push_outbox enable row level security;
revoke all on private.activity_push_outbox from public, anon, authenticated;

create or replace function private.register_activity_push_device(p_platform text, p_token text)
returns void language plpgsql security definer set search_path='' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_platform not in ('android','ios') or p_platform is null or p_token is null or char_length(p_token) not between 32 and 4096 then
    raise exception 'Invalid device';
  end if;
  -- A token is bound to one account, including after switching accounts on one phone.
  -- Delete old jobs before transfer so their recipient can never be changed by token rebinding.
  delete from private.activity_push_outbox q using private.activity_push_devices d
    where q.device_id=d.id and d.platform=p_platform and d.token=p_token and d.user_id<>v_uid;
  delete from private.activity_push_devices where user_id=v_uid and updated_at<now()-interval '90 days';
  if (select count(*) from private.activity_push_devices where user_id=v_uid)>=20 and
     not exists(select 1 from private.activity_push_devices where platform=p_platform and token=p_token) then
    raise exception 'Too many registered devices';
  end if;
  insert into private.activity_push_devices(user_id,platform,token) values(v_uid,p_platform,p_token)
    on conflict(platform,token) do update set user_id=excluded.user_id,updated_at=now();
end $$;
revoke all on function private.register_activity_push_device(text,text) from public,anon;
grant execute on function private.register_activity_push_device(text,text) to authenticated;
create or replace function public.register_push_device(p_platform text,p_token text)
returns void language sql security invoker set search_path='' as $$ select private.register_activity_push_device(p_platform,p_token); $$;
revoke all on function public.register_push_device(text,text) from public,anon;
grant execute on function public.register_push_device(text,text) to authenticated;

create or replace function private.unregister_activity_push_device(p_platform text,p_token text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  delete from private.activity_push_devices where user_id=auth.uid() and platform=p_platform and token=p_token;
end $$;
revoke all on function private.unregister_activity_push_device(text,text) from public,anon;
grant execute on function private.unregister_activity_push_device(text,text) to authenticated;
create or replace function public.unregister_push_device(p_platform text,p_token text)
returns void language sql security invoker set search_path='' as $$ select private.unregister_activity_push_device(p_platform,p_token); $$;
revoke all on function public.unregister_push_device(text,text) from public,anon;
grant execute on function public.unregister_push_device(text,text) to authenticated;

create or replace function private.enqueue_activity_push()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into private.activity_push_outbox(notification_id,device_id,recipient_id)
  select new.id,d.id,new.user_id from private.activity_push_devices d where d.user_id=new.user_id
  on conflict do nothing;
  return new;
end $$;
revoke all on function private.enqueue_activity_push() from public,anon,authenticated;
create trigger enqueue_activity_push after insert on public.activity_notifications
for each row execute function private.enqueue_activity_push();

create or replace function private.claim_activity_push(p_platforms text[],p_limit integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service access required'; end if;
  -- Cancellation, reading, muting, leaving, blocking, account changes and deletion all suppress queued delivery.
  update private.activity_push_outbox q set state='skipped',lease_id=null
  where q.state in ('pending','sending') and q.available_at<=now() and not exists(
    select 1 from public.activity_notifications n
    join private.activity_push_devices d on d.id=q.device_id and d.user_id=q.recipient_id
    join public.participants p on p.activity_id=n.activity_id and p.user_id=n.user_id and p.status in ('joined','checked_in')
    where n.id=q.notification_id and n.user_id=q.recipient_id and n.read_at is null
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
    'platform',d.platform,'token',d.token,'activity_id',n.activity_id,'title',a.title,
    'body',left(coalesce(p.display_name,'Someone')||': '||c.body,200))), '[]'::jsonb) into result
  from claimed q join private.activity_push_devices d on d.id=q.device_id
    join public.activity_notifications n on n.id=q.notification_id
    join public.activities a on a.id=n.activity_id join public.activity_comments c on c.id=n.comment_id
    join public.profiles p on p.id=n.actor_id;
  return result;
end $$;
revoke all on function private.claim_activity_push(text[],integer) from public,anon,authenticated;
grant execute on function private.claim_activity_push(text[],integer) to service_role;
create or replace function public.claim_activity_push(p_platforms text[],p_limit integer default 50)
returns jsonb language sql security invoker set search_path='' as $$ select private.claim_activity_push(p_platforms,p_limit); $$;
revoke all on function public.claim_activity_push(text[],integer) from public,anon,authenticated;
grant execute on function public.claim_activity_push(text[],integer) to service_role;

create or replace function private.finish_activity_push(p_id uuid,p_lease uuid,p_outcome text,p_error text default null)
returns void language plpgsql security definer set search_path='' as $$
declare v_device uuid;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service access required'; end if;
  if p_outcome not in ('sent','retry','invalid') then raise exception 'Invalid outcome'; end if;
  update private.activity_push_outbox set state=case when p_outcome='sent' then 'sent' when p_outcome='invalid' then 'failed' when attempts>=8 then 'failed' else 'pending' end,
    lease_id=null,last_error=left(p_error,80),available_at=now()+make_interval(secs=>least(3600,30*power(2,attempts)::integer))
  where id=p_id and lease_id=p_lease and state='sending' returning device_id into v_device;
  if p_outcome='invalid' and v_device is not null then delete from private.activity_push_devices where id=v_device; end if;
end $$;
revoke all on function private.finish_activity_push(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function private.finish_activity_push(uuid,uuid,text,text) to service_role;
create or replace function public.finish_activity_push(p_id uuid,p_lease uuid,p_outcome text,p_error text default null)
returns void language sql security invoker set search_path='' as $$ select private.finish_activity_push(p_id,p_lease,p_outcome,p_error); $$;
revoke all on function public.finish_activity_push(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.finish_activity_push(uuid,uuid,text,text) to service_role;

-- Delivery is disabled until provider setup is complete and the private Vault flag is enabled.
create or replace function private.dispatch_activity_push()
returns void language plpgsql security definer set search_path='' as $$
declare v_secret text; v_enabled text;
begin
  select decrypted_secret into v_enabled from vault.decrypted_secrets where name='activity_push_enabled' limit 1;
  if v_enabled is distinct from 'true' then return; end if;
  if not exists(select 1 from private.activity_push_outbox where state in ('pending','sending') and available_at<=now()) then return; end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name='activity_push_delivery_secret' limit 1;
  if v_secret is null then return; end if;
  perform net.http_post(
    url:='https://looquulhfwjwferfefbp.supabase.co/functions/v1/activity-push',
    headers:=jsonb_build_object('Content-Type','application/json','x-push-secret',v_secret),
    body:='{}'::jsonb,timeout_milliseconds:=10000);
exception when others then
  -- A delivery service outage must never prevent posting a valid comment.
  -- Pending outbox rows remain available for the scheduled retry.
  return;
end $$;
revoke all on function private.dispatch_activity_push() from public,anon,authenticated;

create or replace function private.verify_activity_push_secret(p_secret text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service access required'; end if;
  return p_secret is not null and char_length(p_secret)>=32 and exists(
    select 1 from vault.decrypted_secrets where name='activity_push_delivery_secret' and decrypted_secret=p_secret);
end $$;
revoke all on function private.verify_activity_push_secret(text) from public,anon,authenticated;
grant execute on function private.verify_activity_push_secret(text) to service_role;
create or replace function public.verify_activity_push_secret(p_secret text)
returns boolean language sql security invoker set search_path='' as $$ select private.verify_activity_push_secret(p_secret); $$;
revoke all on function public.verify_activity_push_secret(text) from public,anon,authenticated;
grant execute on function public.verify_activity_push_secret(text) to service_role;

create or replace function private.dispatch_activity_push_after_insert()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform private.dispatch_activity_push();
  return null;
end $$;
revoke all on function private.dispatch_activity_push_after_insert() from public,anon,authenticated;
create trigger dispatch_activity_push after insert on public.activity_notifications
for each statement execute function private.dispatch_activity_push_after_insert();

select cron.schedule('wannajoin-deliver-activity-push','* * * * *',$$select private.dispatch_activity_push();$$);
