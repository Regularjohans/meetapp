-- Expand predefined activity categories from 125 to 131 with Animals and Help tags.
-- Values and order match public/js/constants.js verbatim.
-- Additive only: preserves all existing rows and does NOT coerce 'Phone Call' to is_phone_call = true.
alter table public.activities drop constraint activities_category_check;
alter table public.activities add constraint activities_category_check check (category=any(array[
'Walk','Phone Call','Sport','Music','Humane Help','Drink / Coffee','Other','Food',
'Breakfast','Lunch','Dinner','Brunch','Cooking','Baking','Picnic','Barbecue',
'Physical activity','Workout','Running','Movement','Hiking','Cycling','Swimming','Gym',
'Yoga','Stretching','Dancing','Tennis','Padel','Badminton','Table tennis','Football',
'Basketball','Volleyball','Climbing','Skating','Skiing','Kayaking','Dog walk','Nature',
'Beach','Board games','Card games','Video games','Quiz','Movies','Reading','Art',
'Photography','Museum','Concert','Karaoke','Shopping','Study','Work together','Language exchange',
'Volunteering','Errands','Explore the city','Talking','Hanging out','Deep talks','Tea','Ice cream',
'Bakery','Street food','Pub / Bar','Sauna','Ice bath','Pilates','Boxing','Martial arts',
'Golf','Disc golf','Bowling','Billiards / Pool','Darts','Chess','Squash','Skateboarding',
'Surfing','Snowboarding','Cross-country skiing','Fishing','Camping','Stargazing','Drawing','Painting',
'Knitting / Crafts','Writing','Singing','Jam session','Theater','Stand-up comedy','Thrifting','Flea market',
'Gardening','Day trip','Road trip','Meditation','Book club','Networking','Dog park','Sunset watching',
'Horseback riding','Horse care','Pet sitting','Animals / Pets','Urgent help','Quick favor',
'Companion','Group activity','One on one','Pair','2 on 2','Small group','Beginner','Intermediate',
'Advanced','All levels','Free','Fee','Fun','Relaxed','Social','Quiet',
'Active','Creative','Spontaneous','Outdoors','Indoors'
]));

alter table public.activities drop constraint activities_categories_check;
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
'Volunteering','Errands','Explore the city','Talking','Hanging out','Deep talks','Tea','Ice cream',
'Bakery','Street food','Pub / Bar','Sauna','Ice bath','Pilates','Boxing','Martial arts',
'Golf','Disc golf','Bowling','Billiards / Pool','Darts','Chess','Squash','Skateboarding',
'Surfing','Snowboarding','Cross-country skiing','Fishing','Camping','Stargazing','Drawing','Painting',
'Knitting / Crafts','Writing','Singing','Jam session','Theater','Stand-up comedy','Thrifting','Flea market',
'Gardening','Day trip','Road trip','Meditation','Book club','Networking','Dog park','Sunset watching',
'Horseback riding','Horse care','Pet sitting','Animals / Pets','Urgent help','Quick favor',
'Companion','Group activity','One on one','Pair','2 on 2','Small group','Beginner','Intermediate',
'Advanced','All levels','Free','Fee','Fun','Relaxed','Social','Quiet',
'Active','Creative','Spontaneous','Outdoors','Indoors'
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
'Volunteering','Errands','Explore the city','Talking','Hanging out','Deep talks','Tea','Ice cream',
'Bakery','Street food','Pub / Bar','Sauna','Ice bath','Pilates','Boxing','Martial arts',
'Golf','Disc golf','Bowling','Billiards / Pool','Darts','Chess','Squash','Skateboarding',
'Surfing','Snowboarding','Cross-country skiing','Fishing','Camping','Stargazing','Drawing','Painting',
'Knitting / Crafts','Writing','Singing','Jam session','Theater','Stand-up comedy','Thrifting','Flea market',
'Gardening','Day trip','Road trip','Meditation','Book club','Networking','Dog park','Sunset watching',
'Horseback riding','Horse care','Pet sitting','Animals / Pets','Urgent help','Quick favor',
'Companion','Group activity','One on one','Pair','2 on 2','Small group','Beginner','Intermediate',
'Advanced','All levels','Free','Fee','Fun','Relaxed','Social','Quiet',
'Active','Creative','Spontaneous','Outdoors','Indoors'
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
'Volunteering','Errands','Explore the city','Talking','Hanging out','Deep talks','Tea','Ice cream',
'Bakery','Street food','Pub / Bar','Sauna','Ice bath','Pilates','Boxing','Martial arts',
'Golf','Disc golf','Bowling','Billiards / Pool','Darts','Chess','Squash','Skateboarding',
'Surfing','Snowboarding','Cross-country skiing','Fishing','Camping','Stargazing','Drawing','Painting',
'Knitting / Crafts','Writing','Singing','Jam session','Theater','Stand-up comedy','Thrifting','Flea market',
'Gardening','Day trip','Road trip','Meditation','Book club','Networking','Dog park','Sunset watching',
'Horseback riding','Horse care','Pet sitting','Animals / Pets','Urgent help','Quick favor',
'Companion','Group activity','One on one','Pair','2 on 2','Small group','Beginner','Intermediate',
'Advanced','All levels','Free','Fee','Fun','Relaxed','Social','Quiet',
'Active','Creative','Spontaneous','Outdoors','Indoors'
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

