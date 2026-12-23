-- Stop coercing activities with only the 'Phone Call' category to is_phone_call = true.
-- 'Phone Call' is now a regular selectable category with normal location/meetup behavior.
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
  return new;
end $$;
revoke all on function private.sync_activity_categories() from public,anon,authenticated;

