-- Additive, backward-compatible support for optional @Place venue tags and HTTPS event/booking links.
-- Frozen Android 23 / iOS 24 builds ignore nullable columns and continue to work unchanged.

alter table public.activities add column if not exists venue_tag text;
alter table public.activities add column if not exists external_url text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'activities_venue_tag_len') then
    alter table public.activities
      add constraint activities_venue_tag_len
      check (venue_tag is null or (char_length(btrim(venue_tag)) between 1 and 80));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'activities_external_url_https') then
    alter table public.activities
      add constraint activities_external_url_https
      check (external_url is null or (char_length(external_url) <= 500 and external_url ~* '^https://[^[:space:]]+$'));
  end if;
end $$;

create index if not exists idx_activities_venue_tag_lower
  on public.activities (lower(venue_tag))
  where venue_tag is not null and deleted_at is null;

create or replace function public.update_activity(
  p_activity_id uuid,
  p_changes jsonb,
  p_expected_updated_at timestamptz default null
)
returns public.activities
language plpgsql
set search_path to ''
as $function$
declare
  current_activity public.activities;
  edited public.activities;
  item record;
  allowed text[] := array[
    'title','description','city','meeting_spot','meeting_lat','meeting_lng',
    'venue_tag','external_url',
    'activity_date','start_time','end_time','categories','category','is_phone_call','max_people'
  ];
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' then
    raise exception 'Activity changes must be an object' using errcode='22023';
  end if;
  for item in select key, value from jsonb_each(p_changes) loop
    if not (item.key = any(allowed)) then
      raise exception 'Cannot edit field: %', item.key using errcode='22023';
    end if;
    if item.key in ('meeting_spot','meeting_lat','meeting_lng','venue_tag','external_url') and item.value = 'null'::jsonb then
      continue;
    end if;
    if (item.key = 'categories' and jsonb_typeof(item.value) <> 'array')
      or (item.key in ('max_people','meeting_lat','meeting_lng') and jsonb_typeof(item.value) <> 'number')
      or (item.key = 'is_phone_call' and jsonb_typeof(item.value) <> 'boolean')
      or (item.key not in ('categories','max_people','is_phone_call','meeting_lat','meeting_lng') and jsonb_typeof(item.value) <> 'string') then
      raise exception 'Invalid value for %', item.key using errcode='22023';
    end if;
    if item.key = 'categories' then
      if jsonb_array_length(item.value) not between 1 and 12 or exists (
        select 1 from jsonb_array_elements(item.value) v where jsonb_typeof(v) <> 'string'
      ) then
        raise exception 'Choose 1 to 12 valid categories' using errcode='22023';
      end if;
    end if;
  end loop;
  select * into current_activity from public.activities where id = p_activity_id for update;
  if not found or current_activity.creator_id <> auth.uid() then
    raise exception 'Only the host can edit this activity' using errcode='42501';
  end if;
  if p_expected_updated_at is not null and p_expected_updated_at is distinct from current_activity.updated_at then
    raise exception 'This activity changed. Reload it before saving.' using errcode='40001';
  end if;
  edited := jsonb_populate_record(current_activity, p_changes);
  if p_changes ? 'category' and not (p_changes ? 'categories')
    and edited.category is distinct from current_activity.category then
    edited.categories := array[edited.category];
  end if;
  update public.activities set
    title = edited.title,
    description = edited.description,
    city = edited.city,
    meeting_spot = edited.meeting_spot,
    meeting_lat = edited.meeting_lat,
    meeting_lng = edited.meeting_lng,
    venue_tag = edited.venue_tag,
    external_url = edited.external_url,
    activity_date = edited.activity_date,
    start_time = edited.start_time,
    end_time = edited.end_time,
    categories = edited.categories,
    category = edited.category,
    is_phone_call = edited.is_phone_call,
    max_people = edited.max_people
  where id = p_activity_id
  returning * into edited;
  return edited;
end $function$;

