-- Allow optional / unlimited group size using sentinel value 999 while keeping 2..12 explicit limits
-- and full backward compatibility with active native store review builds.
alter table public.activities
  drop constraint if exists activities_max_people_check;

alter table public.activities
  add constraint activities_max_people_check
  check ((max_people between 2 and 12) or max_people = 999);
