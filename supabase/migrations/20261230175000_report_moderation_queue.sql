-- Additive moderation triage status for content_reports and safety_flags
alter table public.content_reports
  add column if not exists status text not null default 'open'
    check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  add column if not exists reviewed_at timestamptz,
  add column if not exists resolution_note text not null default '';

alter table public.safety_flags
  add column if not exists status text not null default 'open'
    check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  add column if not exists reviewed_at timestamptz,
  add column if not exists resolution_note text not null default '';

create index if not exists idx_content_reports_open
  on public.content_reports (created_at desc)
  where status = 'open';

create index if not exists idx_safety_flags_open
  on public.safety_flags (created_at desc)
  where status = 'open';

create schema if not exists private;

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
  r.resolution_note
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
  f.resolution_note
from public.safety_flags f
left join public.profiles p on p.id = f.reporter_id;

revoke all on private.moderation_report_queue from public, anon, authenticated;
