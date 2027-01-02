begin;
-- Rollback-only synthetic fixture. Disable dispatch transactionally: no HTTP requests or provider sends.
alter table public.activity_notifications disable trigger dispatch_activity_push;
create function pg_temp.fixture_id(n integer) returns uuid language sql immutable as $$ select ('98763000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
create function pg_temp.assert_true(ok boolean,message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception '%',message; end if; end $$;
create function pg_temp.as_user(n integer) returns text language sql as $$ select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture_id(n),'role','authenticated')::text,true) $$;
create temp table edit_test_state(name text primary key,value jsonb);
grant all on edit_test_state to authenticated,service_role;
insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
select pg_temp.fixture_id(n),'authenticated','authenticated','activity-edit-'||n||'@example.invalid','{"provider":"google","providers":["google"]}'::jsonb,'{}'::jsonb from generate_series(1,12)n;
insert into public.profiles(id,display_name,home_city)
select pg_temp.fixture_id(n),'Activity test '||n,'Oslo' from generate_series(1,12)n;
insert into public.activities(id,creator_id,title,category,city,meeting_spot,activity_date,start_time,end_time,max_people)
values(pg_temp.fixture_id(1000),pg_temp.fixture_id(1),'Activity edit fixture','Walk','Oslo','Entrance',current_date+1,'12:00','13:00',12);
insert into public.participants(activity_id,user_id,role,status)
select pg_temp.fixture_id(1000),pg_temp.fixture_id(n),'guest','joined' from unnest(array[1,2,5,6,7,8,12])n;
update public.participants set status='left' where activity_id=pg_temp.fixture_id(1000) and user_id=pg_temp.fixture_id(8);
insert into public.activity_likes(activity_id,user_id)
select pg_temp.fixture_id(1000),pg_temp.fixture_id(n) from unnest(array[5,6,7,10,12])n;
insert into public.activity_comments(id,activity_id,author_id,body)
select pg_temp.fixture_id(2000+n),pg_temp.fixture_id(1000),pg_temp.fixture_id(n),'Interested in this activity.' from unnest(array[4,5,6,7,11,12])n;
insert into public.blocked_users(blocker_id,blocked_id) values(pg_temp.fixture_id(7),pg_temp.fixture_id(1)),(pg_temp.fixture_id(1),pg_temp.fixture_id(12));

set local role authenticated;
select pg_temp.as_user(3);
-- Like is independent of joining; duplicate requests can use ON CONFLICT DO NOTHING.
insert into public.activity_likes(activity_id,user_id) values(pg_temp.fixture_id(1000),pg_temp.fixture_id(3)) on conflict do nothing;
insert into public.activity_likes(activity_id,user_id) values(pg_temp.fixture_id(1000),pg_temp.fixture_id(3)) on conflict do nothing;
select pg_temp.assert_true((select like_count=6 from public.activity_like_counts where activity_id=pg_temp.fixture_id(1000)),'Like count/idempotence failed');
select pg_temp.assert_true(not exists(select 1 from public.participants where activity_id=pg_temp.fixture_id(1000) and user_id=pg_temp.fixture_id(3)),'Like joined implicitly');
-- Any signed-in reader can mute, including someone who only liked or commented.
select public.set_activity_comment_muted(pg_temp.fixture_id(1000),true);
select public.set_activity_comment_muted(pg_temp.fixture_id(1000),false);
select pg_temp.as_user(6);
select public.set_activity_comment_muted(pg_temp.fixture_id(1000),true);
select pg_temp.as_user(9);
do $$ declare n integer; begin
  delete from public.activity_likes where activity_id=pg_temp.fixture_id(1000) and user_id=pg_temp.fixture_id(3); get diagnostics n=row_count;
  perform pg_temp.assert_true(n=0,'Deleted another user like');
  begin insert into public.activity_likes(activity_id,user_id) values(pg_temp.fixture_id(1000),pg_temp.fixture_id(9+1)); raise exception 'Forged another user like'; exception when insufficient_privilege then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"title":"Unauthorized"}'); raise exception 'Nonhost RPC edit succeeded'; exception when insufficient_privilege then null; end;
end $$;
-- Joined users have lifecycle permissions, but cannot change editable details directly.
select pg_temp.as_user(2);
do $$ begin
  begin update public.activities set description='Unauthorized' where id=pg_temp.fixture_id(1000); raise exception 'Joined guest direct edit succeeded';
    exception when raise_exception then if sqlerrm<>'Only the host can edit meetup details' then raise; end if; end;
end $$;
select pg_temp.as_user(1);
insert into edit_test_state values('initial_revision',to_jsonb((select updated_at from public.activities where id=pg_temp.fixture_id(1000))));
select public.update_activity(pg_temp.fixture_id(1000),jsonb_build_object('title','  Updated walk  ','description','  A longer route.  ',
  'city','Bergen','meeting_spot','Park gate','meeting_lat',60.3913,'meeting_lng',5.3221,'activity_date',current_date+2,'start_time','14:00','end_time','15:30',
  'categories',jsonb_build_array('Music','Walk','Music'),'max_people',11),(select (value#>>'{}')::timestamptz from edit_test_state where name='initial_revision'));
insert into edit_test_state values('first_revision',to_jsonb((select updated_at from public.activities where id=pg_temp.fixture_id(1000))));
reset role;
do $$ declare recipients uuid[]; begin
  select array_agg(user_id order by user_id) into recipients from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='activity_updated';
  perform pg_temp.assert_true(recipients=array[pg_temp.fixture_id(2),pg_temp.fixture_id(3),pg_temp.fixture_id(4),pg_temp.fixture_id(5),pg_temp.fixture_id(10),pg_temp.fixture_id(11)],'Wrong deduplicated edit recipients, mute/block/self/left filter');
  perform pg_temp.assert_true((select count(distinct event_id)=1 from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='activity_updated'),'Edit batch IDs differ');
  perform pg_temp.assert_true((select bool_and(created_at=(select updated_at from public.activities where id=pg_temp.fixture_id(1000))) from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='activity_updated'),'Notification cutoff does not equal activity revision');
  perform pg_temp.assert_true((select bool_and(comment_id is null and change_fields @> array['description','categories','end_time','title'] and summary like '%location%' and summary like '%duration%') from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='activity_updated'),'Missing edit summary/fields');
  perform pg_temp.assert_true((select title='Updated walk' and description='A longer route.' and categories=array['Walk','Music'] and category='Walk' and meeting_lat=60.3913 and meeting_lng=5.3221 and status='open' and started_at is null and completed_at is null from public.activities where id=pg_temp.fixture_id(1000)),'Edit normalization changed lifecycle or canonical fields');
  perform pg_temp.assert_true(not exists(select 1 from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='comment' and user_id in (pg_temp.fixture_id(3),pg_temp.fixture_id(4),pg_temp.fixture_id(10),pg_temp.fixture_id(11))),'Comment notifications expanded beyond joined users');
end $$;

set local role authenticated;
select pg_temp.as_user(1);
do $$ begin
  perform public.update_activity(pg_temp.fixture_id(1000),'{"title":"  Updated walk ","categories":["Music","Walk","Music"]}');
  perform public.update_activity(pg_temp.fixture_id(1000),'{}');
  perform pg_temp.assert_true((select updated_at=(select (value#>>'{}')::timestamptz from edit_test_state where name='first_revision') from public.activities where id=pg_temp.fixture_id(1000)),'No-op/reordered categories changed revision');
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"title":"Stale"}',(select (value#>>'{}')::timestamptz from edit_test_state where name='initial_revision')); raise exception 'Stale revision saved'; exception when serialization_failure then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"creator_id":"98763000-0000-4000-8000-000000000002"}'); raise exception 'Identity field accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"status":"completed"}'); raise exception 'Lifecycle field accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"description":null}'); raise exception 'Null description accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"categories":[]}'); raise exception 'Empty categories accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"categories":["Unknown"]}'); raise exception 'Invalid category accepted'; exception when check_violation then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"max_people":3}'); raise exception 'Capacity below joined accepted'; exception when check_violation then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"start_time":"23:30","end_time":"23:30"}'); raise exception 'Zero-duration interval accepted'; exception when check_violation then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),jsonb_build_object('description',repeat('x',2001))); raise exception 'Oversized description accepted'; exception when check_violation then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),jsonb_build_object('city',repeat('x',121))); raise exception 'Oversized city accepted'; exception when check_violation then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),jsonb_build_object('meeting_spot',repeat('x',301))); raise exception 'Oversized meeting spot accepted'; exception when check_violation then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"meeting_lat":91,"meeting_lng":0}'); raise exception 'Invalid latitude accepted'; exception when check_violation then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"meeting_lat":0,"meeting_lng":181}'); raise exception 'Invalid longitude accepted'; exception when check_violation then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"meeting_lat":null}'); raise exception 'Incomplete GPS pin accepted'; exception when check_violation then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"meeting_lat":"60.0","meeting_lng":5}'); raise exception 'Nonnumeric GPS pin accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1000),'{"description":"kill yourself"}'); raise exception 'Description content filter bypassed';
    exception when raise_exception then if sqlerrm not like 'This text contains prohibited content.%' then raise; end if; end;
end $$;
reset role;
select pg_temp.assert_true((select count(*)=6 from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='activity_updated'),'No-op or failed saves notified');
set local role authenticated;
select pg_temp.as_user(3);
select pg_temp.assert_true((select count(*)=1 from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='activity_updated'),'Like-only recipient cannot read own update or sees others');
select public.mark_activity_comments_read(pg_temp.fixture_id(1000),'infinity');
select pg_temp.assert_true((select read_at is null from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='activity_updated'),'Comment read consumed activity update');
select public.mark_activity_updates_read(pg_temp.fixture_id(1000),(select (value#>>'{}')::timestamptz-interval '1 microsecond' from edit_test_state where name='first_revision'));
select pg_temp.assert_true((select read_at is null from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='activity_updated'),'Read cutoff consumed a newer update');
select public.mark_activity_updates_read(pg_temp.fixture_id(1000),(select (value#>>'{}')::timestamptz from edit_test_state where name='first_revision'));
select pg_temp.assert_true((select read_at is not null from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='activity_updated'),'Update read cutoff failed');

-- A direct owner update must fan out identically. Register only synthetic devices after seed comments.
do $$ declare n integer; begin
  foreach n in array array[2,3,4,5,10,11] loop
    perform pg_temp.as_user(n); perform public.register_push_device('ios','fixture-edit-'||lpad(n::text,51,'0'));
  end loop;
end $$;
select pg_temp.as_user(1);
update public.activities set description='The route has changed.' where id=pg_temp.fixture_id(1000);
insert into edit_test_state values('second_revision',to_jsonb((select updated_at from public.activities where id=pg_temp.fixture_id(1000))));
select pg_temp.as_user(3);
select public.mark_activity_updates_read(pg_temp.fixture_id(1000),(select (value#>>'{}')::timestamptz from edit_test_state where name='first_revision'));
select pg_temp.assert_true((select count(*)=1 from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='activity_updated' and read_at is null),'Old cutoff consumed later edit');
-- A remaining interest keeps updates after leaving; the last interest removal clears them.
select pg_temp.as_user(5);
update public.participants set status='left' where activity_id=pg_temp.fixture_id(1000) and user_id=pg_temp.fixture_id(5);
select pg_temp.assert_true((select count(*)=2 from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='activity_updated'),'Leaving removed updates despite like/comment interest');
select pg_temp.assert_true(not exists(select 1 from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='comment'),'Leaving retained comment notifications');
select pg_temp.as_user(10);
delete from public.activity_likes where activity_id=pg_temp.fixture_id(1000) and user_id=pg_temp.fixture_id(10);
select pg_temp.as_user(11);
delete from public.activity_comments where id=pg_temp.fixture_id(2011);
-- Mute/block/read may change after enqueue and must be rechecked at claim time.
select pg_temp.as_user(2);
select public.set_activity_comment_muted(pg_temp.fixture_id(1000),true);
select pg_temp.as_user(4);
insert into public.blocked_users(blocker_id,blocked_id) values(pg_temp.fixture_id(4),pg_temp.fixture_id(1));
select pg_temp.as_user(3);
select public.mark_activity_updates_read(pg_temp.fixture_id(1000),(select (value#>>'{}')::timestamptz from edit_test_state where name='second_revision'));
reset role;
select pg_temp.assert_true(not exists(select 1 from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='activity_updated' and user_id in (pg_temp.fixture_id(10),pg_temp.fixture_id(11))),'Removing last like/comment retained update notifications');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
insert into edit_test_state values('claims',public.claim_activity_push(array['ios'],100));
do $$ declare claims jsonb; begin
  select coalesce(jsonb_agg(x),'[]'::jsonb) into claims from edit_test_state s, jsonb_array_elements(s.value)x
    where s.name='claims' and x->>'activity_id'=pg_temp.fixture_id(1000)::text and x->>'kind'='activity_updated';
  perform pg_temp.assert_true(jsonb_array_length(claims)=1,'Push claim did not recheck all interests/read/mute/block');
  perform pg_temp.assert_true(claims->0->>'token'='fixture-edit-'||lpad('5',51,'0'),'Push claim lost nonjoined recipient with remaining interests');
  perform pg_temp.assert_true(claims->0->>'kind'='activity_updated' and claims->0->>'body' like '%Updated description.%','Push edit payload missing kind/summary');
  perform pg_temp.assert_true(not exists(select 1 from jsonb_array_elements(public.claim_activity_push(array['ios'],100))x
    where x->>'activity_id'=pg_temp.fixture_id(1000)::text and x->>'kind'='activity_updated'),'Push edit claimed twice');
end $$;
reset role;
select set_config('request.jwt.claims','{}',true);

-- Guest confirmation/completion must preserve old category order and the detail revision.
insert into public.activities(id,creator_id,title,category,categories,is_phone_call,city,activity_date,start_time,end_time,max_people)
values(pg_temp.fixture_id(1001),pg_temp.fixture_id(1),'Lifecycle regression fixture','Walk',array['Walk','Other'],true,'Oslo',current_date,'12:00','13:00',3);
insert into public.participants(activity_id,user_id,role,status)
select pg_temp.fixture_id(1001),pg_temp.fixture_id(n),'guest','joined' from unnest(array[1,2])n;
alter table public.activities disable trigger trg_01_sync_activity_categories;
update public.activities set categories=array['Other','Walk'],category='Other' where id=pg_temp.fixture_id(1001);
alter table public.activities enable trigger trg_01_sync_activity_categories;
insert into edit_test_state values('lifecycle_revision',to_jsonb((select updated_at from public.activities where id=pg_temp.fixture_id(1001))));
set local role authenticated;
select pg_temp.as_user(1);
select public.confirm_meetup(pg_temp.fixture_id(1001));
select pg_temp.as_user(2);
select public.confirm_meetup(pg_temp.fixture_id(1001));
select public.complete_activity(pg_temp.fixture_id(1001));
select public.complete_activity(pg_temp.fixture_id(1001));
select pg_temp.assert_true((select status='completed' and description='' and categories=array['Other','Walk'] and category='Other' and updated_at=(select (value#>>'{}')::timestamptz from edit_test_state where name='lifecycle_revision') from public.activities where id=pg_temp.fixture_id(1001)),'Guest lifecycle changed details/revision');
select pg_temp.as_user(1);
select public.update_activity(pg_temp.fixture_id(1001),'{"title":"Edited after completion","description":"Completed walk notes","city":"Bergen","meeting_spot":"Gate","activity_date":"2027-01-02","start_time":"14:00","end_time":"15:00","categories":["Walk","Music"]}');
reset role;
select pg_temp.assert_true((select count(*)=1 from public.activity_notifications where activity_id=pg_temp.fixture_id(1001) and kind='activity_updated'),'Lifecycle transition notified or completed edit failed');
select pg_temp.assert_true((select bool_and(completed_count=1) from public.profiles where id in (pg_temp.fixture_id(1),pg_temp.fixture_id(2))),'Editing/completing changed completed counts');
select pg_temp.assert_true((select status='completed' and completed_at is not null from public.activities where id=pg_temp.fixture_id(1001)),'Editing completed activity reset lifecycle');
set local role authenticated;
select pg_temp.as_user(1);
do $$ begin
  begin perform public.update_activity(pg_temp.fixture_id(1001),'{"is_phone_call":false}'); raise exception 'Changed meetup type after check-in';
    exception when raise_exception then if sqlerrm<>'Cannot change the meetup type after check-in' then raise; end if; end;
  perform public.update_activity(pg_temp.fixture_id(1001),'{"start_time":"23:30","end_time":"01:00"}');
  perform pg_temp.assert_true((select start_time='23:30:00' and end_time='01:00:00' from public.activities where id=pg_temp.fixture_id(1001)),'Overnight update did not persist');
  perform public.update_activity(pg_temp.fixture_id(1001),'{"start_time":"23:59","end_time":"00:00"}');
  perform pg_temp.assert_true((select start_time='23:59:00' and end_time='00:00:00' from public.activities where id=pg_temp.fixture_id(1001)),'Midnight-end update did not persist');
end $$;
-- Neither recipient data nor notification contents can be forged by an authenticated caller.
select pg_temp.as_user(3);
do $$ begin
  begin insert into public.activity_notifications(user_id,activity_id,actor_id,created_at,kind,event_id,change_fields,summary) values(pg_temp.fixture_id(3),pg_temp.fixture_id(1000),pg_temp.fixture_id(1),now(),'activity_updated',gen_random_uuid(),array['title'],'Forged'); raise exception 'Notification insert allowed'; exception when insufficient_privilege then null; end;
  begin update public.activity_notifications set summary='Forged' where activity_id=pg_temp.fixture_id(1000); raise exception 'Notification content update allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Removing an activity cascades likes, edit notifications and all delivery jobs.
set local role authenticated;
select pg_temp.as_user(1);
select public.update_activity(pg_temp.fixture_id(1000),'{"meeting_lat":null,"meeting_lng":null}');
select pg_temp.assert_true((select meeting_lat is null and meeting_lng is null and city='Bergen' and meeting_spot='Park gate' from public.activities where id=pg_temp.fixture_id(1000)),'Clearing pin removed text location');
reset role;
select pg_temp.assert_true((select bool_and(change_fields=array['meeting_lat','meeting_lng'] and summary='Updated location.') from public.activity_notifications where activity_id=pg_temp.fixture_id(1000) and kind='activity_updated' and created_at=(select updated_at from public.activities where id=pg_temp.fixture_id(1000))),'Pin-only change did not notify as location');
insert into edit_test_state values('deleted_activity_jobs',(select coalesce(jsonb_agg(q.id),'[]'::jsonb)
  from private.activity_push_outbox q join public.activity_notifications n on n.id=q.notification_id where n.activity_id=pg_temp.fixture_id(1000)));
delete from public.activities where id=pg_temp.fixture_id(1000);
select pg_temp.assert_true(not exists(select 1 from public.activity_likes where activity_id=pg_temp.fixture_id(1000)),'Activity deletion retained likes');
select pg_temp.assert_true(not exists(select 1 from public.activity_notifications where activity_id=pg_temp.fixture_id(1000)),'Activity deletion retained notifications');
select pg_temp.assert_true(not exists(select 1 from private.activity_push_outbox q where q.id::text in
  (select jsonb_array_elements_text(value) from edit_test_state where name='deleted_activity_jobs')),'Activity deletion retained delivery jobs');
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$ begin
  begin perform 1 from public.activity_likes; raise exception 'Anon likes read allowed'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.activity_like_counts; raise exception 'Anon like-count read allowed'; exception when insufficient_privilege then null; end;
  begin perform public.update_activity(pg_temp.fixture_id(1001),'{"title":"Anon"}'); raise exception 'Anon edit allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'PASS: host edits, validation, revision conflicts/no-op saves, likes ownership/counts, distinct interest fanout, private read cutoffs, mute/block/unfollow suppression, update push payload, lifecycle compatibility and cascades; all fixtures rolled back.' as result;
