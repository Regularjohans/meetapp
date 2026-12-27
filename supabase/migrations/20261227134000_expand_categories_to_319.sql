-- Expand predefined categories from 300 to 319 while preserving hybrid custom tags (1..30 chars, no '#' or control chars, max 12 tags).
-- Values and order match public/js/constants.js verbatim.
-- Additive only: preserves all existing rows and does NOT coerce 'Phone Call' to is_phone_call = true.
alter table public.activities drop constraint if exists activities_category_check;
alter table public.activities add constraint activities_category_check check (
category is not null
and char_length(btrim(category)) between 1 and 30
and category !~ E'[#\x01-\x1f\x7f]'
);

alter table public.activities drop constraint if exists activities_categories_check;
alter table public.activities add constraint activities_categories_check check (
categories is not null
and cardinality(categories) between 1 and 12
and array_position(categories, null) is null
);

create or replace function private.canonical_activity_categories(p_categories text[], p_category text)
returns text[] language sql immutable set search_path='' as $$
with input_tags as (
select btrim(regexp_replace(t, '\s+', ' ', 'g')) as tag, ord
from unnest(
case
when coalesce(cardinality(p_categories), 0) = 0 then array[coalesce(p_category, 'Other')]
else p_categories
end
) with ordinality as src(t, ord)
where t is not null and btrim(regexp_replace(t, '\s+', ' ', 'g')) <> ''
),
allowed_list as (
select c, n from unnest(array[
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
'Help','Care','Caretaking','Lending a hand','Urgent','Hurry','Last minute',
'Cat care','Dog training','Barn chores','Birdwatching','Farm visit','Dog meetup',
'Need help now','Emergency favor',
'Moving help','House sitting','Plant care','Car ride / Lift','Grocery run',
'Tech help','Repair / DIY','Assembly / IKEA','Babysitting','Senior support',
'Trail running','Bouldering','Paddleboarding','Rowing','Sailing','Foraging',
'Berry picking','Mushroom picking','Rollerblading','Orienteering','CrossFit',
'Calisthenics','Kickboxing','Frisbee','Pickleball','Handball','Ice skating','Sledding',
'Coffee walk','Waffles','Pizza','Sushi','Tacos','Ramen','Tapas','Wine tasting',
'Craft beer','Potluck','Farmers market','Hot chocolate',
'Live music','Escape room','Arcade','Pottery','Woodworking','Sewing',
'Sketching','Street photography','Open mic','Vinyl / Record shop',
'Silent reading','Journaling','Coding / Tech','Brainstorming',
'Rave','Party','Lottery','Clubbing','Festival','DJ set','House party','Pregame',
'Afterparty','Rooftop hangout','Pub quiz','Improv','Poetry','Music production',
'Choir','Filmmaking','Podcasting','Art gallery','New in town','Car meet',
'Bingo','Poker','Dungeons & Dragons','Puzzles','Lego','Origami','Embroidery',
'Crochet','Calligraphy','3D printing','Movie marathon','Anime','Comics / Manga',
'Laser tag','Mini golf','Mahjong','Backgammon','Catan / Strategy games','VR gaming',
'LAN party','Spa / Wellness','Breathwork',
'Bonfire','Hammock','Wild swimming','Snorkeling','Scuba diving','Canoeing','Rafting',
'Boat trip','Island hopping','Sunrise watching','Northern lights','Geocaching',
'Metal detecting','Kite flying','Urban exploring','Motorcycle ride','Cabin trip',
'Snowshoeing','Ice fishing','Botanical garden',
'Parkour','Jump rope','Powerlifting','Weightlifting','Spinning','Zumba',
'Salsa / Bachata','Swing dancing','Ballet','Gymnastics','Archery','Fencing',
'Jiu-jitsu','Wrestling','Rugby','Floorball','Ice hockey','Kitesurfing',
'Matcha','Bubble tea','Smoothies','Mocktails','Cocktails','Burger','Pasta',
'Dumplings','Kebab','Dessert','Cheese tasting','Food truck',
'Cat cafe','Shelter volunteering','Aquarium visit','Zoo visit',
'Bike repair','Tutoring','Jump start car','Lost item search',
'Challenge','Friendly dare','Bucket list','Try something new','Comfort zone',
'Scavenger hunt','Photo challenge','Mystery plan','Bathing','Cold plunge',
'Step challenge','Sunrise swim','Food challenge','Coffee crawl','Thrift challenge',
'Skill swap','Blind book swap',
'Companion','Group activity','One on one','Pair','2 on 2','Small group','Beginner','Intermediate',
'Advanced','All levels','Free','Fee','Fun','Relaxed','Social','Quiet',
'Active','Creative','Spontaneous','Outdoors','Indoors','Playful','Friendly'
]) with ordinality as a(c, n)
),
predefined as (
select distinct on (a.n) a.c, a.n
from input_tags i
join allowed_list a on lower(a.c) = lower(i.tag)
order by a.n
),
custom as (
select distinct on (lower(i.tag)) i.tag
from input_tags i
left join allowed_list a on lower(a.c) = lower(i.tag)
where a.c is null
and char_length(i.tag) between 1 and 30
and i.tag !~ E'[#\x01-\x1f\x7f]'
order by lower(i.tag), i.ord
)
select coalesce(
(select array_agg(c order by n) from predefined),
'{}'::text[]
) || coalesce(
(select array_agg(tag order by lower(tag)) from custom),
'{}'::text[]
);
$$;
revoke all on function private.canonical_activity_categories(text[], text) from public, anon, authenticated;

create or replace function private.sync_activity_categories()
returns trigger language plpgsql security definer set search_path='' as $$
begin
if tg_op = 'UPDATE' then
if new.categories is not distinct from old.categories and new.category is not distinct from old.category then
return new;
end if;
if new.categories is not distinct from old.categories and new.category is distinct from old.category then
new.categories := array[new.category];
end if;
end if;
if coalesce(cardinality(new.categories), 0) = 0 then
new.categories := array[new.category];
end if;
if cardinality(new.categories) not between 1 and 12 then
raise exception 'Choose 1 to 12 valid categories' using errcode = '23514';
end if;
if exists (
select 1 from unnest(new.categories) c
where c is null
or char_length(btrim(regexp_replace(c, '\s+', ' ', 'g'))) not between 1 and 30
or btrim(regexp_replace(c, '\s+', ' ', 'g')) ~ E'[#\x01-\x1f\x7f]'
) then
raise exception 'Choose valid activity categories (max 30 characters each, no #)' using errcode = '23514';
end if;
new.categories := private.canonical_activity_categories(new.categories, new.category);
if cardinality(new.categories) not between 1 and 12 then
raise exception 'Choose 1 to 12 valid categories' using errcode = '23514';
end if;
new.category := new.categories[1];
return new;
end $$;
revoke all on function private.sync_activity_categories() from public, anon, authenticated;

do $$
declare r record;
begin
for r in
select conname from pg_constraint
where conrelid = 'public.notification_preferences'::regclass
and contype = 'c'
and pg_get_constraintdef(oid) ilike '%activity_categories%'
loop
execute format('alter table public.notification_preferences drop constraint %I', r.conname);
end loop;
end $$;
alter table public.notification_preferences
add constraint notification_preferences_activity_categories_check
check (cardinality(activity_categories) <= 500 and array_position(activity_categories, null) is null);

create or replace function private.validate_notification_preferences()
returns trigger language plpgsql security definer set search_path='' as $$
declare canonical text[];
begin
if auth.uid() is not null and auth.uid() <> new.user_id then
raise exception 'Only your notification settings can be changed' using errcode = '42501';
end if;
if tg_op = 'UPDATE' and new.user_id <> old.user_id then
raise exception 'Cannot reassign notification settings' using errcode = '42501';
end if;
if new.activity_categories is null or cardinality(new.activity_categories) > 500 or array_position(new.activity_categories, null) is not null then
raise exception 'Choose valid notification categories' using errcode = '22023';
end if;
if cardinality(new.activity_categories) = 0 then return new; end if;
canonical := private.canonical_activity_categories(new.activity_categories, null);
if cardinality(canonical) <> cardinality(new.activity_categories) then
raise exception 'Choose valid notification categories' using errcode = '22023';
end if;
new.activity_categories := canonical;
return new;
end $$;
revoke all on function private.validate_notification_preferences() from public, anon, authenticated;

