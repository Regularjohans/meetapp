begin;
-- Synthetic fixtures only. No provider calls; everything, including trigger state, rolls back.
alter table public.activity_notifications disable trigger dispatch_activity_push;
create function pg_temp.category_id(n integer) returns uuid language sql immutable as $$ select ('98765000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
create function pg_temp.assert_true(ok boolean,message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception '%',message; end if; end $$;
create function pg_temp.category_user(n integer) returns text language sql as $$ select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.category_id(n),'role','authenticated')::text,true) $$;
create temp table category_test_state(name text primary key,value jsonb);
grant all on category_test_state to authenticated;
insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
select pg_temp.category_id(n),'authenticated','authenticated','category-test-'||n||'@example.invalid','{"provider":"google","providers":["google"]}'::jsonb,'{}'::jsonb from generate_series(1,6)n;
insert into public.profiles(id,display_name,home_city)
select pg_temp.category_id(n),'Category test '||n,'Oslo' from generate_series(1,6)n;
-- A legacy row can retain its pre-existing noncanonical ordering through lifecycle-only writes.
insert into public.activities(id,creator_id,title,category,categories,is_phone_call,city,activity_date,start_time,end_time,max_people)
values(pg_temp.category_id(1000),pg_temp.category_id(1),'Legacy categories fixture','Walk',array['Walk','Other'],true,'Oslo',current_date,'12:00','13:00',12);
alter table public.activities disable trigger trg_01_sync_activity_categories;
update public.activities set category='Other',categories=array['Other','Walk'] where id=pg_temp.category_id(1000);
alter table public.activities enable trigger trg_01_sync_activity_categories;
insert into category_test_state values('legacy_revision',to_jsonb((select updated_at from public.activities where id=pg_temp.category_id(1000))));
insert into public.participants(activity_id,user_id) values(pg_temp.category_id(1000),pg_temp.category_id(1)),(pg_temp.category_id(1000),pg_temp.category_id(2));
set local role authenticated;
select pg_temp.category_user(1);
insert into public.activities(id,creator_id,title,category,categories,is_phone_call,city,activity_date,start_time,end_time,max_people)
values(pg_temp.category_id(1001),pg_temp.category_id(1),'Tennis categories fixture','Tennis',array['Fun','Tennis','Pair','Physical activity','Free','Beginner'],false,'Oslo',current_date+1,'12:00','13:00',12);
select pg_temp.assert_true((select category='Physical activity' and categories=array['Physical activity','Tennis','Pair','Beginner','Free','Fun'] and not is_phone_call from public.activities where id=pg_temp.category_id(1001)),'Six tennis tags or canonical order failed');
insert into category_test_state values('tennis_revision',to_jsonb((select updated_at from public.activities where id=pg_temp.category_id(1001))));
-- The category column and insert fallback also accept a new standalone category.
insert into public.activities(id,creator_id,title,category,city,activity_date,start_time,end_time,max_people)
values(pg_temp.category_id(1002),pg_temp.category_id(1),'Standalone tennis fixture','Tennis','Oslo',current_date+1,'12:00','13:00',12);
select pg_temp.assert_true((select categories=array['Tennis'] and category='Tennis' from public.activities where id=pg_temp.category_id(1002)),'New single category insert failed');
reset role;
insert into public.participants(activity_id,user_id)
select pg_temp.category_id(1001),pg_temp.category_id(n) from unnest(array[1,2,5,6])n;
insert into public.activity_likes(activity_id,user_id)
select pg_temp.category_id(1001),pg_temp.category_id(n) from unnest(array[2,3,5,6])n;
do $$ declare n integer; begin
  foreach n in array array[2,4,5,6] loop
    perform pg_temp.category_user(n);
    insert into public.activity_comments(id,activity_id,author_id,body)
    values(pg_temp.category_id(2000+n),pg_temp.category_id(1001),pg_temp.category_id(n),'Interested in tennis.');
  end loop;
end $$;
insert into public.blocked_users(blocker_id,blocked_id) values(pg_temp.category_id(6),pg_temp.category_id(1));
set local role authenticated;
select pg_temp.category_user(5);
select public.set_activity_comment_muted(pg_temp.category_id(1001),true);
select pg_temp.category_user(1);
-- Omitted categories and unchanged legacy-primary writes preserve all expanded labels.
select public.update_activity(pg_temp.category_id(1001),'{"title":"Tennis categories fixture"}');
select public.update_activity(pg_temp.category_id(1001),'{"category":"Physical activity"}');
select public.update_activity(pg_temp.category_id(1001),'{"categories":["Fun","Free","Beginner","Pair","Tennis","Physical activity","Tennis"]}');
update public.activities set categories=array['Fun','Free','Beginner','Pair','Tennis','Physical activity'] where id=pg_temp.category_id(1001);
select pg_temp.assert_true((select categories=array['Physical activity','Tennis','Pair','Beginner','Free','Fun'] and updated_at=(select (value#>>'{}')::timestamptz from category_test_state where name='tennis_revision') from public.activities where id=pg_temp.category_id(1001)),'Unchanged/reordered edit lost labels or changed revision');
reset role;
select pg_temp.assert_true(not exists(select 1 from public.activity_notifications where activity_id=pg_temp.category_id(1001) and kind='activity_updated'),'No-op categories created notifications');
set local role authenticated;
select pg_temp.category_user(1);
-- Exactly twelve raw values succeed, through both INSERT and RPC.
insert into public.activities(id,creator_id,title,category,categories,city,activity_date,start_time,end_time,max_people)
values(pg_temp.category_id(1003),pg_temp.category_id(1),'Twelve categories fixture','Physical activity',array['Physical activity','Workout','Running','Movement','Tennis','Companion','Pair','Beginner','Free','Fun','Outdoors','Active'],'Oslo',current_date+1,'12:00','13:00',12);
select public.update_activity(pg_temp.category_id(1001),'{"categories":["Physical activity","Workout","Running","Movement","Tennis","Companion","Pair","Beginner","Free","Fun","Outdoors","Active"]}');
select pg_temp.assert_true((select cardinality(categories)=12 and not is_phone_call and status='open' from public.activities where id=pg_temp.category_id(1001)),'Twelve category RPC changed phone/lifecycle');
reset role;
do $$ begin
  perform pg_temp.assert_true((select array_agg(user_id order by user_id)=array[pg_temp.category_id(2),pg_temp.category_id(3),pg_temp.category_id(4)] from public.activity_notifications where activity_id=pg_temp.category_id(1001) and kind='activity_updated'),'Category edit recipient union/mute/block/self filtering failed');
  perform pg_temp.assert_true((select count(distinct event_id)=1 and bool_and(change_fields=array['categories']) from public.activity_notifications where activity_id=pg_temp.category_id(1001) and kind='activity_updated'),'Category edit not a single categorized event');
end $$;
set local role authenticated;
select pg_temp.category_user(1);
update public.activities set categories=array['Physical activity','Workout','Running','Movement','Tennis','Companion','Pair','Beginner','Free','Fun','Indoors','Active'] where id=pg_temp.category_id(1001);
-- Aliases are search-only. Raw arrays over twelve are rejected even when duplicates would collapse.
do $$ declare invalid jsonb; over_limit text[]:=array['Walk','Phone Call','Sport','Music','Humane Help','Drink / Coffee','Other','Food','Breakfast','Lunch','Dinner','Brunch','Cooking']; begin
  foreach invalid in array array['["Soccer"]'::jsonb,'["tennis"]'::jsonb,'["#Tennis"]'::jsonb,'["Tennis "]'::jsonb] loop
    begin perform public.update_activity(pg_temp.category_id(1001),jsonb_build_object('categories',invalid)); raise exception 'Alias/custom category accepted by RPC'; exception when check_violation then null; end;
  end loop;
  begin perform public.update_activity(pg_temp.category_id(1001),'{"category":"Soccer"}'); raise exception 'Legacy category alias accepted'; exception when check_violation then null; end;
  begin perform public.update_activity(pg_temp.category_id(1001),jsonb_build_object('categories',over_limit)); raise exception 'Thirteen categories accepted by RPC'; exception when invalid_parameter_value then null; end;
  begin perform public.update_activity(pg_temp.category_id(1001),jsonb_build_object('categories',array_fill('Tennis'::text,array[13]))); raise exception 'Thirteen duplicate values accepted by RPC'; exception when invalid_parameter_value then null; end;
  begin perform public.update_activity(pg_temp.category_id(1001),'{"categories":["Tennis",null]}'); raise exception 'Null category accepted by RPC'; exception when invalid_parameter_value then null; end;
  begin update public.activities set categories=over_limit where id=pg_temp.category_id(1001); raise exception 'Thirteen categories accepted by direct update'; exception when check_violation then null; end;
  begin update public.activities set categories=array['Tennis',null] where id=pg_temp.category_id(1001); raise exception 'Null direct category accepted'; exception when check_violation then null; end;
  begin update public.activities set categories=array['Soccer'] where id=pg_temp.category_id(1001); raise exception 'Alias accepted by direct update'; exception when check_violation then null; end;
  begin insert into public.activities(id,creator_id,title,category,categories,city,activity_date,start_time,end_time,max_people)
    values(pg_temp.category_id(1090),pg_temp.category_id(1),'Oversize fixture','Walk',over_limit,'Oslo',current_date+1,'12:00','13:00',12); raise exception 'Thirteen categories accepted by insert'; exception when check_violation then null; end;
  begin insert into public.activities(id,creator_id,title,category,city,activity_date,start_time,end_time,max_people)
    values(pg_temp.category_id(1091),pg_temp.category_id(1),'Alias fixture','Soccer','Oslo',current_date+1,'12:00','13:00',12); raise exception 'Alias accepted by insert'; exception when check_violation then null; end;
end $$;
select pg_temp.category_user(2);
do $$ begin
  begin perform public.update_activity(pg_temp.category_id(1001),'{"categories":["Tennis"]}'); raise exception 'Guest RPC category edit succeeded'; exception when insufficient_privilege then null; end;
  begin update public.activities set categories=array['Tennis'] where id=pg_temp.category_id(1001); raise exception 'Guest direct category edit succeeded'; exception when raise_exception then if sqlerrm<>'Only the host can edit meetup details' then raise; end if; end;
end $$;
reset role;
select pg_temp.assert_true((select count(*)=6 and count(distinct event_id)=2 from public.activity_notifications where activity_id=pg_temp.category_id(1001) and kind='activity_updated'),'Failed updates notified or direct edit did not fan out once');
-- Lifecycle transitions preserve legacy bytes and never emit category-edit notifications.
set local role authenticated;
select pg_temp.category_user(1);
select public.update_activity(pg_temp.category_id(1000),'{"category":"Other"}');
select public.confirm_meetup(pg_temp.category_id(1000));
select pg_temp.category_user(2);
select public.confirm_meetup(pg_temp.category_id(1000));
select public.complete_activity(pg_temp.category_id(1000));
select pg_temp.assert_true((select status='completed' and categories=array['Other','Walk'] and category='Other' and updated_at=(select (value#>>'{}')::timestamptz from category_test_state where name='legacy_revision') from public.activities where id=pg_temp.category_id(1000)),'Legacy lifecycle/no-op category edit changed details');
select pg_temp.category_user(1);
do $$ begin
  begin perform public.update_activity(pg_temp.category_id(1000),'{"is_phone_call":false}'); raise exception 'Meetup type changed after check-in'; exception when raise_exception then if sqlerrm<>'Cannot change the meetup type after check-in' then raise; end if; end;
end $$;
select public.update_activity(pg_temp.category_id(1002),'{"categories":["Phone Call"],"is_phone_call":false}');
select pg_temp.assert_true((select is_phone_call and categories=array['Phone Call'] from public.activities where id=pg_temp.category_id(1002)),'Pure phone category did not force remote type');
select public.update_activity(pg_temp.category_id(1002),'{"categories":["Tennis","Phone Call"],"is_phone_call":false}');
select pg_temp.assert_true((select not is_phone_call and categories=array['Phone Call','Tennis'] from public.activities where id=pg_temp.category_id(1002)),'Mixed phone tags changed explicit type semantics');
reset role;
select pg_temp.assert_true(not exists(select 1 from public.activity_notifications where activity_id=pg_temp.category_id(1000) and kind='activity_updated'),'Legacy lifecycle sent edit notice');
select pg_temp.assert_true((select bool_and(completed_count=1) from public.profiles where id in (pg_temp.category_id(1),pg_temp.category_id(2))),'Category migration changed completion counts');
rollback;
select 'PASS: expanded predefined categories, six-tag tennis, exact twelve limit, invalid aliases, canonical no-op edits, legacy data/lifecycle, host authorization and category-notification fanout; all synthetic data rolled back.' as result;
