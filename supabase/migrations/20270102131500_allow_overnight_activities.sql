-- Allow activities to continue past midnight (duration 1 minute to 23 hours 59 minutes)
-- by requiring end_time <> start_time instead of end_time > start_time.
-- Compatible with frozen Android 23 / iOS 24 builds, which submit end_time > start_time.
alter table public.activities
  drop constraint if exists activities_end_after_start;

alter table public.activities
  drop constraint if exists activities_nonzero_duration;

alter table public.activities
  add constraint activities_nonzero_duration
  check (end_time <> start_time);

