-- Instant email notifications for content_reports and safety_flags via pg_net + Supabase Vault + Resend
create extension if not exists pg_net with schema extensions;
create schema if not exists private;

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
  v_source text;
  v_target_type text;
  v_target_id text;
  v_subject text;
  v_body text;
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

  select display_name into v_reporter_name
  from public.profiles
  where id = new.reporter_id;

  if tg_table_name = 'safety_flags' then
    v_source := 'Safety flag';
    v_target_type := 'activity';
    v_target_id := new.activity_id::text;
  else
    v_source := 'Content report';
    v_target_type := coalesce(new.target_type, 'unknown');
    v_target_id := coalesce(new.target_id, '');
  end if;

  v_subject := format('[Wanna Join] %s: %s', v_source, coalesce(new.reason, 'New report'));
  v_body := concat_ws(
    E'\n',
    format('Source: %s', v_source),
    format('Report ID: %s', new.id),
    format('Target: %s (%s)', v_target_type, v_target_id),
    format('Reason: %s', coalesce(new.reason, '')),
    format('Details: %s', nullif(trim(coalesce(new.details, '')), '')),
    format('Reporter: %s (%s)', coalesce(v_reporter_name, 'Unknown'), new.reporter_id),
    format('Created at: %s', coalesce(new.created_at, now())),
    '',
    'Triage query in Supabase SQL Editor:',
    'select * from private.moderation_report_queue where status = ''open'' order by created_at desc;'
  );

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || v_api_key,
      'Content-Type', 'application/json'
    ),
    body := jsonb_build_object(
      'from', v_from,
      'to', jsonb_build_array(v_to),
      'subject', v_subject,
      'text', v_body
    ),
    timeout_milliseconds := 10000
  );

  return new;
exception when others then
  -- Never let an email outage prevent saving a user report.
  return new;
end;
$$;

revoke all on function private.notify_moderation_report() from public, anon, authenticated;

drop trigger if exists notify_content_report_email on public.content_reports;
create trigger notify_content_report_email
  after insert on public.content_reports
  for each row execute function private.notify_moderation_report();

drop trigger if exists notify_safety_flag_email on public.safety_flags;
create trigger notify_safety_flag_email
  after insert on public.safety_flags
  for each row execute function private.notify_moderation_report();
