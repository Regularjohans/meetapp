-- Broaden the predefined category set without updating existing activity rows.
-- Values/order match public/js/constants.js; aliases remain search-only and are never stored.
-- Keep the original seven values first so legacy categories and no-op comparison remain stable.
alter table public.activities drop constraint activities_category_check;
alter table public.activities add constraint activities_category_check check (category=any(array[
    'Walk','Phone Call','Sport','Music','Humane Help','Drink / Coffee','Other','Food',
    'Breakfast','Lunch','Dinner','Brunch','Cooking','Baking','Picnic','Barbecue',
    'Physical activity','Workout','Running','Movement','Hiking','Cycling','Swimming','Gym',
    'Yoga','Stretching','Dancing','Tennis','Padel','Badminton','Table tennis','Football',
    'Basketball','Volleyball','Climbing','Skating','Skiing','Kayaking','Dog walk','Nature',
    'Beach','Board games','Card games','Video games','Quiz','Movies','Reading','Art',
    'Photography','Museum','Concert','Karaoke','Shopping','Study','Work together','Language exchange',
    'Volunteering','Errands','Explore the city','Companion','Group activity','One on one','Pair','2 on 2',
    'Small group','Beginner','Intermediate','Advanced','All levels','Free','Fee','Fun',
    'Relaxed','Social','Quiet','Active','Creative','Spontaneous','Outdoors','Indoors'
  ]));

-- Preserve legacy order; normalization occurs only when category fields actually change.
alter table public.activities add constraint activities_categories_check check (
  categories is not null and cardinality(categories) between 1 and 12
  and array_position(categories,null) is null
  and categories <@ array[
    'Walk','Phone Call','Sport','Music','Humane Help','Drink / Coffee','Other','Food',
    'Breakfast','Lunch','Dinner','Brunch','Cooking','Baking','Picnic','Barbecue',
    'Physical activity','Workout','Running','Movement','Hiking','Cycling','Swimming','Gym',
    'Yoga','Stretching','Dancing','Tennis','Padel','Badminton','Table tennis','Football',
    'Basketball','Volleyball','Climbing','Skating','Skiing','Kayaking','Dog walk','Nature',
    'Beach','Board games','Card games','Video games','Quiz','Movies','Reading','Art',
    'Photography','Museum','Concert','Karaoke','Shopping','Study','Work together','Language exchange',
    'Volunteering','Errands','Explore the city','Companion','Group activity','One on one','Pair','2 on 2',
    'Small group','Beginner','Intermediate','Advanced','All levels','Free','Fee','Fun',
    'Relaxed','Social','Quiet','Active','Creative','Spontaneous','Outdoors','Indoors'
  ]);

create or replace function private.canonical_activity_categories(p_categories text[],p_category text)
returns text[] language sql immutable set search_path='' as $$
  select coalesce(array_agg(c order by n),'{}'::text[]) from
    unnest(array[
    'Walk','Phone Call','Sport','Music','Humane Help','Drink / Coffee','Other','Food',
    'Breakfast','Lunch','Dinner','Brunch','Cooking','Baking','Picnic','Barbecue',
    'Physical activity','Workout','Running','Movement','Hiking','Cycling','Swimming','Gym',
    'Yoga','Stretching','Dancing','Tennis','Padel','Badminton','Table tennis','Football',
    'Basketball','Volleyball','Climbing','Skating','Skiing','Kayaking','Dog walk','Nature',
    'Beach','Board games','Card games','Video games','Quiz','Movies','Reading','Art',
    'Photography','Museum','Concert','Karaoke','Shopping','Study','Work together','Language exchange',
    'Volunteering','Errands','Explore the city','Companion','Group activity','One on one','Pair','2 on 2',
    'Small group','Beginner','Intermediate','Advanced','All levels','Free','Fee','Fun',
    'Relaxed','Social','Quiet','Active','Creative','Spontaneous','Outdoors','Indoors'
  ]) with ordinality as allowed(c,n)
    where c=any(case when coalesce(cardinality(p_categories),0)=0 then array[coalesce(p_category,'Other')] else p_categories end);
$$;
revoke all on function private.canonical_activity_categories(text[],text) from public,anon,authenticated;
create or replace function private.sync_activity_categories()
returns trigger language plpgsql security definer set search_path='' as $$
declare allowed text[]:=array[
    'Walk','Phone Call','Sport','Music','Humane Help','Drink / Coffee','Other','Food',
    'Breakfast','Lunch','Dinner','Brunch','Cooking','Baking','Picnic','Barbecue',
    'Physical activity','Workout','Running','Movement','Hiking','Cycling','Swimming','Gym',
    'Yoga','Stretching','Dancing','Tennis','Padel','Badminton','Table tennis','Football',
    'Basketball','Volleyball','Climbing','Skating','Skiing','Kayaking','Dog walk','Nature',
    'Beach','Board games','Card games','Video games','Quiz','Movies','Reading','Art',
    'Photography','Museum','Concert','Karaoke','Shopping','Study','Work together','Language exchange',
    'Volunteering','Errands','Explore the city','Companion','Group activity','One on one','Pair','2 on 2',
    'Small group','Beginner','Intermediate','Advanced','All levels','Free','Fee','Fun',
    'Relaxed','Social','Quiet','Active','Creative','Spontaneous','Outdoors','Indoors'
  ];
begin
  if tg_op='UPDATE' then
    if new.categories is not distinct from old.categories and new.category is not distinct from old.category then
      if new.is_phone_call is distinct from old.is_phone_call and new.categories=array['Phone Call'] then new.is_phone_call:=true; end if;
      return new;
    end if;
    if new.categories is not distinct from old.categories and new.category is distinct from old.category then new.categories:=array[new.category]; end if;
  end if;
  if coalesce(cardinality(new.categories),0)=0 then new.categories:=array[new.category]; end if;
  if cardinality(new.categories) not between 1 and 12 then
    raise exception 'Choose 1 to 12 valid categories' using errcode='23514';
  end if;
  if exists(select 1 from unnest(new.categories) c where c is null or not(c=any(allowed))) then
    raise exception 'Choose valid activity categories' using errcode='23514';
  end if;
  new.categories:=private.canonical_activity_categories(new.categories,new.category);
  if cardinality(new.categories)=0 then raise exception 'Choose at least one activity category' using errcode='23514'; end if;
  new.category:=new.categories[1];
  if new.categories=array['Phone Call'] then new.is_phone_call:=true; end if;
  return new;
end $$;
revoke all on function private.sync_activity_categories() from public,anon,authenticated;
-- Existing trigger order, lifecycle guards, revision comparison and notification fanout stay in place.

create or replace function public.update_activity(p_activity_id uuid,p_changes jsonb,p_expected_updated_at timestamptz default null)
returns public.activities language plpgsql security invoker set search_path='' as $$
declare current_activity public.activities; edited public.activities; item record;
  allowed text[]:=array['title','description','city','meeting_spot','meeting_lat','meeting_lng','activity_date','start_time','end_time','categories','category','is_phone_call','max_people'];
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
  if p_changes is null or jsonb_typeof(p_changes)<>'object' then raise exception 'Activity changes must be an object' using errcode='22023'; end if;
  for item in select key,value from jsonb_each(p_changes) loop
    if not(item.key=any(allowed)) then raise exception 'Cannot edit field: %',item.key using errcode='22023'; end if;
    if item.key in ('meeting_spot','meeting_lat','meeting_lng') and item.value='null'::jsonb then continue; end if;
    if (item.key='categories' and jsonb_typeof(item.value)<>'array')
      or (item.key in ('max_people','meeting_lat','meeting_lng') and jsonb_typeof(item.value)<>'number')
      or (item.key='is_phone_call' and jsonb_typeof(item.value)<>'boolean')
      or (item.key not in ('categories','max_people','is_phone_call','meeting_lat','meeting_lng') and jsonb_typeof(item.value)<>'string') then
      raise exception 'Invalid value for %',item.key using errcode='22023';
    end if;
    if item.key='categories' then
      if jsonb_array_length(item.value) not between 1 and 12 or exists(select 1 from jsonb_array_elements(item.value) v where jsonb_typeof(v)<>'string') then
        raise exception 'Choose 1 to 12 valid categories' using errcode='22023';
      end if;
    end if;
  end loop;
  select * into current_activity from public.activities where id=p_activity_id for update;
  if not found or current_activity.creator_id<>auth.uid() then raise exception 'Only the host can edit this activity' using errcode='42501'; end if;
  if p_expected_updated_at is not null and p_expected_updated_at is distinct from current_activity.updated_at then
    raise exception 'This activity changed. Reload it before saving.' using errcode='40001';
  end if;
  edited:=jsonb_populate_record(current_activity,p_changes);
  -- Explicit categories take precedence; category-only requests support older clients.
  -- An unchanged legacy primary value must not erase newer multi-category selections.
  if p_changes ? 'category' and not(p_changes ? 'categories')
    and edited.category is distinct from current_activity.category then edited.categories:=array[edited.category]; end if;
  update public.activities set title=edited.title,description=edited.description,city=edited.city,meeting_spot=edited.meeting_spot,
    meeting_lat=edited.meeting_lat,meeting_lng=edited.meeting_lng,
    activity_date=edited.activity_date,start_time=edited.start_time,end_time=edited.end_time,categories=edited.categories,
    category=edited.category,is_phone_call=edited.is_phone_call,max_people=edited.max_people
    where id=p_activity_id returning * into edited;
  return edited;
end $$;
revoke all on function public.update_activity(uuid,jsonb,timestamptz) from public,anon;
grant execute on function public.update_activity(uuid,jsonb,timestamptz) to authenticated;
