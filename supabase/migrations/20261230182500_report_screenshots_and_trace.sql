-- Lightweight report evidence: private screenshot upload, tamper-proof content snapshot,
-- reply_to reporter email in alert emails, and admin-only full user history trace.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'report-evidence',
  'report-evidence',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

drop policy if exists report_evidence_insert_own on storage.objects;
create policy report_evidence_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'report-evidence'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

alter table public.content_reports
  add column if not exists reported_user_id uuid references public.profiles(id) on delete set null,
  add column if not exists content_snapshot text not null default '',
  add column if not exists screenshot_path text;

create index if not exists idx_content_reports_reported_user
  on public.content_reports (reported_user_id, created_at desc)
  where reported_user_id is not null;

create schema if not exists private;

create or replace function private.snapshot_content_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target_uuid uuid;
  v_owner uuid;
  v_snapshot text := '';
begin
  if new.target_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    v_target_uuid := new.target_id::uuid;
  else
    return new;
  end if;

  if new.target_type = 'activity' then
    select
      a.creator_id,
      concat_ws(' | ', a.title, nullif(trim(coalesce(a.description, '')), ''), nullif(trim(coalesce(a.meeting_spot, '')), ''), a.city, a.activity_date::text)
    into v_owner, v_snapshot
    from public.activities a
    where a.id = v_target_uuid;
  elsif new.target_type = 'comment' then
    select c.author_id, c.body
    into v_owner, v_snapshot
    from public.activity_comments c
    where c.id = v_target_uuid;
  elsif new.target_type = 'moment' then
    select m.author_id, m.reflection
    into v_owner, v_snapshot
    from public.public_moments m
    where m.id = v_target_uuid;
  elsif new.target_type = 'post_comment' then
    select pc.author_id, pc.body
    into v_owner, v_snapshot
    from public.post_comments pc
    where pc.id = v_target_uuid;
  elsif new.target_type = 'user' then
    select p.id, concat_ws(' · ', p.display_name, nullif(trim(coalesce(p.home_city, '')), ''))
    into v_owner, v_snapshot
    from public.profiles p
    where p.id = v_target_uuid;
  end if;

  if new.reported_user_id is null and v_owner is not null then
    new.reported_user_id := v_owner;
  end if;

  if coalesce(new.content_snapshot, '') = '' and coalesce(v_snapshot, '') <> '' then
    new.content_snapshot := left(v_snapshot, 2000);
  end if;

  return new;
exception when others then
  return new;
end;
$$;

revoke all on function private.snapshot_content_report() from public, anon, authenticated;

drop trigger if exists snapshot_content_report_before_insert on public.content_reports;
create trigger snapshot_content_report_before_insert
  before insert on public.content_reports
  for each row execute function private.snapshot_content_report();

create or replace view private.moderation_report_queue as
select
  'content_report'::text as source,
  r.id,
  r.status,
  r.created_at,
  r.reason,
  r.details,
  r.target_type,
  r.target_id,
  r.reporter_id,
  p.display_name as reporter_name,
  r.reviewed_at,
  r.resolution_note,
  r.reported_user_id,
  r.content_snapshot,
  r.screenshot_path
from public.content_reports r
left join public.profiles p on p.id = r.reporter_id
union all
select
  'safety_flag'::text as source,
  f.id,
  f.status,
  f.created_at,
  f.reason,
  f.details,
  'activity'::text as target_type,
  f.activity_id::text as target_id,
  f.reporter_id,
  p.display_name as reporter_name,
  f.reviewed_at,
  f.resolution_note,
  a.creator_id as reported_user_id,
  concat_ws(' | ', a.title, nullif(trim(coalesce(a.description, '')), ''), a.city, a.activity_date::text) as content_snapshot,
  null::text as screenshot_path
from public.safety_flags f
left join public.profiles p on p.id = f.reporter_id
left join public.activities a on a.id = f.activity_id;

revoke all on private.moderation_report_queue from public, anon, authenticated;

create or replace function private.notify_moderation_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_api_key text;
  v_to text;
  v_from text;
  v_reporter_name text;
  v_reporter_email text;
  v_reported_user_id uuid;
  v_reported_name text;
  v_reported_email text;
  v_source text;
  v_target_type text;
  v_target_id text;
  v_snapshot text := '';
  v_screenshot_path text := '';
  v_subject text;
  v_body text;
  v_payload jsonb;
begin
  select decrypted_secret into v_api_key
  from vault.decrypted_secrets
  where name = 'resend_api_key'
  limit 1;

  if v_api_key is null or char_length(trim(v_api_key)) = 0 then
    return new;
  end if;

  select coalesce(
    (select decrypted_secret from vault.decrypted_secrets where name = 'report_alert_email' limit 1),
    'wannajoinsupport@gmail.com'
  ) into v_to;

  select coalesce(
    (select decrypted_secret from vault.decrypted_secrets where name = 'report_alert_from' limit 1),
    'Wanna Join Reports <onboarding@resend.dev>'
  ) into v_from;

  select p.display_name into v_reporter_name
  from public.profiles p
  where p.id = new.reporter_id;

  select u.email into v_reporter_email
  from auth.users u
  where u.id = new.reporter_id;

  if tg_table_name = 'safety_flags' then
    v_source := 'Safety flag';
    v_target_type := 'activity';
    v_target_id := new.activity_id::text;
    select a.creator_id, concat_ws(' | ', a.title, nullif(trim(coalesce(a.description, '')), ''), a.city, a.activity_date::text)
    into v_reported_user_id, v_snapshot
    from public.activities a
    where a.id = new.activity_id;
  else
    v_source := 'Content report';
    v_target_type := coalesce(new.target_type, 'unknown');
    v_target_id := coalesce(new.target_id, '');
    v_reported_user_id := new.reported_user_id;
    v_snapshot := coalesce(new.content_snapshot, '');
    v_screenshot_path := coalesce(new.screenshot_path, '');
  end if;

  if v_reported_user_id is not null then
    select p.display_name into v_reported_name
    from public.profiles p
    where p.id = v_reported_user_id;

    select u.email into v_reported_email
    from auth.users u
    where u.id = v_reported_user_id;
  end if;

  v_subject := format('[Wanna Join] %s: %s', v_source, coalesce(new.reason, 'New report'));
  v_body := concat_ws(
    E'\n',
    format('Source: %s', v_source),
    format('Report ID: %s', new.id),
    format('Target: %s (%s)', v_target_type, v_target_id),
    case when v_reported_user_id is not null
      then format('Reported user: %s <%s> (%s)', coalesce(v_reported_name, 'Unknown'), coalesce(v_reported_email, 'no email'), v_reported_user_id)
      else null end,
    format('Reason: %s', coalesce(new.reason, '')),
    format('Details: %s', coalesce(nullif(trim(coalesce(new.details, '')), ''), '(none)')),
    case when char_length(trim(v_snapshot)) > 0
      then format('Content snapshot: %s', v_snapshot)
      else null end,
    case when char_length(trim(v_screenshot_path)) > 0
      then format('Screenshot: bucket "report-evidence" -> %s (https://supabase.com/dashboard/project/looquulhfwjwferfefbp/storage/buckets/report-evidence)', v_screenshot_path)
      else null end,
    format('Reporter: %s <%s> (%s)', coalesce(v_reporter_name, 'Unknown'), coalesce(v_reporter_email, 'no email'), new.reporter_id),
    format('Created at: %s', coalesce(new.created_at, now())),
    '',
    case when v_reported_user_id is not null
      then format('Trace full DB history for reported user:%sselect * from private.trace_user_activity(''%s'');', E'\n', v_reported_user_id)
      else 'Triage query in Supabase SQL Editor:' || E'\n' || 'select * from private.moderation_report_queue where status = ''open'' order by created_at desc;' end
  );

  v_payload := jsonb_build_object(
    'from', v_from,
    'to', jsonb_build_array(v_to),
    'subject', v_subject,
    'text', v_body
  );

  if v_reporter_email is not null and position('@' in v_reporter_email) > 1 then
    v_payload := v_payload || jsonb_build_object('reply_to', v_reporter_email);
  end if;

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || v_api_key,
      'Content-Type', 'application/json'
    ),
    body := v_payload,
    timeout_milliseconds := 10000
  );

  return new;
exception when others then
  return new;
end;
$$;

revoke all on function private.notify_moderation_report() from public, anon, authenticated;

create or replace function private.trace_user_activity(p_user_id uuid)
returns table (
  kind text,
  created_at timestamptz,
  item_id text,
  summary text
)
language sql
stable
security definer
set search_path = ''
as $$
  select 'profile'::text, p.created_at, p.id::text, concat_ws(' · ', p.display_name, p.home_city)
  from public.profiles p
  where p.id = p_user_id
  union all
  select 'activity'::text, a.created_at, a.id::text, concat_ws(' | ', a.title, nullif(trim(coalesce(a.description, '')), ''), a.city, a.activity_date::text)
  from public.activities a
  where a.creator_id = p_user_id
  union all
  select 'activity_comment'::text, c.created_at, c.id::text, c.body
  from public.activity_comments c
  where c.author_id = p_user_id
  union all
  select 'post'::text, m.created_at, m.id::text, m.reflection
  from public.public_moments m
  where m.author_id = p_user_id
  union all
  select 'post_comment'::text, pc.created_at, pc.id::text, pc.body
  from public.post_comments pc
  where pc.author_id = p_user_id
  union all
  select 'report_against'::text, r.created_at, r.id::text, concat_ws(' | ', r.status, r.reason, nullif(trim(coalesce(r.details, '')), ''), nullif(trim(coalesce(r.content_snapshot, '')), ''), r.screenshot_path)
  from public.content_reports r
  where r.reported_user_id = p_user_id
  union all
  select 'report_filed'::text, r.created_at, r.id::text, concat_ws(' | ', r.status, r.target_type, r.reason, nullif(trim(coalesce(r.details, '')), ''), r.screenshot_path)
  from public.content_reports r
  where r.reporter_id = p_user_id
  union all
  select 'safety_flag_filed'::text, f.created_at, f.id::text, concat_ws(' | ', f.status, f.reason, nullif(trim(coalesce(f.details, '')), ''))
  from public.safety_flags f
  where f.reporter_id = p_user_id
  order by created_at desc;
$$;

revoke all on function private.trace_user_activity(uuid) from public, anon, authenticated;
