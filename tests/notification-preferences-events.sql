begin;
-- Synthetic, rollback-only fixtures. Suppress the statement HTTP dispatcher before fanout.
alter table public.activity_notifications disable trigger dispatch_activity_push;
select set_config('request.jwt.claim.sub','',true);
select set_config('request.jwt.claims','{}',true);
create function pg_temp.nid(n integer) returns uuid language sql immutable as $$ select ('98766000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
create function pg_temp.nuser(n integer) returns text language sql as $$ select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.nid(n),'role','authenticated')::text,true) $$;
create function pg_temp.nassert(ok boolean,message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception '%',message; end if; end $$;
create temp table notification_fixture_state(name text primary key,value jsonb);
grant all on notification_fixture_state to authenticated,service_role;
insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
select pg_temp.nid(n),'authenticated','authenticated','notification-fixture-'||n||'@example.invalid','{"provider":"google","providers":["google"]}'::jsonb,'{}'::jsonb from generate_series(1,12)n;
insert into public.profiles(id,display_name,home_city) select pg_temp.nid(n),'Notification test '||n,'Oslo' from generate_series(1,12)n;

set local role authenticated;
select pg_temp.nuser(2);
select pg_temp.nassert(public.get_notification_preferences()='{"enabled":true,"new_activities":true,"new_posts":true,"activity_categories":[]}'::jsonb,'Default preferences are not all enabled');
select pg_temp.nassert(not exists(select 1 from public.notification_preferences),'Reading defaults inserted a row');
select public.set_notification_preferences(true,true,true,array['Tennis','Food','Tennis']);
select pg_temp.nassert((public.get_notification_preferences()->'activity_categories')='["Food","Tennis"]'::jsonb,'Category preferences were not canonicalized');
select public.set_notification_preferences(true,true,true,'{}');
-- Preference selection has its own 80-category limit, not the 12-category activity limit.
do $$ declare categories text[]:=array['Walk','Phone Call','Sport','Music','Humane Help','Drink / Coffee','Other','Food','Breakfast','Lunch','Dinner','Brunch','Cooking','Baking','Picnic','Barbecue','Physical activity','Workout','Running','Movement','Hiking','Cycling','Swimming','Gym','Yoga','Stretching','Dancing','Tennis','Padel','Badminton','Table tennis','Football','Basketball','Volleyball','Climbing','Skating','Skiing','Kayaking','Dog walk','Nature','Beach','Board games','Card games','Video games','Quiz','Movies','Reading','Art','Photography','Museum','Concert','Karaoke','Shopping','Study','Work together','Language exchange','Volunteering','Errands','Explore the city','Companion','Group activity','One on one','Pair','2 on 2','Small group','Beginner','Intermediate','Advanced','All levels','Free','Fee','Fun','Relaxed','Social','Quiet','Active','Creative','Spontaneous','Outdoors','Indoors']; begin
  perform public.set_notification_preferences(true,true,true,categories);
  perform pg_temp.nassert(jsonb_array_length(public.get_notification_preferences()->'activity_categories')=80,'Preference category limit incorrectly reused activity limit');
  perform public.set_notification_preferences(true,true,true,'{}');
end $$;
do $$ declare changed integer; begin
  begin insert into public.notification_preferences(user_id) values(pg_temp.nid(3)); raise exception 'Forged recipient settings'; exception when insufficient_privilege then null; end;
  update public.notification_preferences set enabled=false where user_id=pg_temp.nid(3); get diagnostics changed=row_count;
  perform pg_temp.nassert(changed=0,'Changed another account preferences');
  begin perform public.set_notification_preferences(true,true,true,array['Custom hashtag']); raise exception 'Unknown preference category accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.set_notification_preferences(true,true,true,array['Tennis',null]); raise exception 'Null preference category accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.set_notification_preferences(true,true,true,array_fill('Tennis'::text,array[81])); raise exception 'Oversize preference list accepted'; exception when invalid_parameter_value then null; end;
end $$;
select pg_temp.nuser(4); select public.set_notification_preferences(true,false,true,'{}');
select pg_temp.nuser(5); select public.set_notification_preferences(false,true,true,'{}');
select pg_temp.nuser(6); select public.set_notification_preferences(true,true,true,array['Food','Tennis']);
select pg_temp.nuser(7); select public.set_notification_preferences(true,true,true,array['Music']);
select pg_temp.nuser(8); select public.set_notification_preferences(true,true,false,'{}');
select pg_temp.nuser(9); insert into public.blocked_users(blocker_id,blocked_id) values(pg_temp.nid(9),pg_temp.nid(1));
select pg_temp.nuser(1); select public.register_push_device('android','notification-fixture-android-'||repeat('a',40));
select pg_temp.nuser(2); select public.register_push_device('ios','notification-fixture-ios-'||repeat('b',40));

select pg_temp.nuser(1);
insert into public.activities(id,creator_id,title,category,categories,city,activity_date,start_time,end_time,max_people,is_phone_call)
values(pg_temp.nid(1000),pg_temp.nid(1),'Notification tennis fixture','Tennis',array['Tennis','Beginner','Free'],'Oslo',current_date+1,'12:00','13:00',12,true);
insert into public.participants(activity_id,user_id,role) values(pg_temp.nid(1000),pg_temp.nid(1),'host');
insert into public.activity_likes(activity_id,user_id) values(pg_temp.nid(1000),pg_temp.nid(1));
reset role;
select pg_temp.nassert((select array_agg(user_id order by user_id)=array[pg_temp.nid(2),pg_temp.nid(3),pg_temp.nid(6),pg_temp.nid(8),pg_temp.nid(10),pg_temp.nid(11),pg_temp.nid(12)]
  from public.activity_notifications where activity_id=pg_temp.nid(1000) and kind='activity_created' and user_id::text like '98766000-%'),'Discovery recipients/self/block/type/master/ANY-category filtering failed');
select pg_temp.nassert(not exists(select 1 from public.activity_notifications where activity_id=pg_temp.nid(1000) and kind in('activity_liked','activity_joined')),'Host own like or join notified');
set local role authenticated;
select pg_temp.nuser(2);
insert into public.activity_likes(activity_id,user_id) values(pg_temp.nid(1000),pg_temp.nid(2)) on conflict do nothing;
insert into public.activity_likes(activity_id,user_id) values(pg_temp.nid(1000),pg_temp.nid(2)) on conflict do nothing;
insert into public.participants(activity_id,user_id) values(pg_temp.nid(1000),pg_temp.nid(2));
update public.participants set status='joined' where activity_id=pg_temp.nid(1000) and user_id=pg_temp.nid(2);
select pg_temp.nuser(3);
insert into public.activity_likes(activity_id,user_id) values(pg_temp.nid(1000),pg_temp.nid(3));
insert into public.participants(activity_id,user_id) values(pg_temp.nid(1000),pg_temp.nid(3));
select pg_temp.nuser(1);
select pg_temp.nassert((select count(*)=4 and bool_and(user_id=pg_temp.nid(1) and read_at is null and comment_id is null and post_id is null and cardinality(change_fields)=0)
  from public.activity_notifications where activity_id=pg_temp.nid(1000) and kind in('activity_liked','activity_joined')),'Host events missing, duplicated or sent to guests');
insert into notification_fixture_state values('host_cutoff',to_jsonb((select max(created_at) from public.activity_notifications where activity_id=pg_temp.nid(1000))));
select public.mark_activity_comments_read(pg_temp.nid(1000),'infinity');
select public.mark_activity_updates_read(pg_temp.nid(1000),'infinity');
select pg_temp.nassert((select count(*)=4 from public.activity_notifications where activity_id=pg_temp.nid(1000) and read_at is null),'Old read RPC consumed host events');
select pg_temp.nuser(4); insert into public.activity_likes(activity_id,user_id) values(pg_temp.nid(1000),pg_temp.nid(4));
select pg_temp.nuser(1);
select public.mark_activity_engagement_read(pg_temp.nid(1000),(select (value#>>'{}')::timestamptz from notification_fixture_state where name='host_cutoff'));
select pg_temp.nassert((select count(*)=1 from public.activity_notifications where activity_id=pg_temp.nid(1000) and read_at is null),'Host cutoff consumed a newer event');

-- Withdrawal clears pending/unread state but retains once-per-person/action dedupe.
select pg_temp.nuser(2);
delete from public.activity_likes where activity_id=pg_temp.nid(1000) and user_id=pg_temp.nid(2);
update public.participants set status='left' where activity_id=pg_temp.nid(1000) and user_id=pg_temp.nid(2);
insert into public.activity_likes(activity_id,user_id) values(pg_temp.nid(1000),pg_temp.nid(2));
update public.participants set status='joined' where activity_id=pg_temp.nid(1000) and user_id=pg_temp.nid(2);
reset role;
select pg_temp.nassert((select count(*)=2 and bool_and(read_at is not null) from public.activity_notifications where activity_id=pg_temp.nid(1000) and actor_id=pg_temp.nid(2) and kind in('activity_liked','activity_joined')),'Re-like or rejoin replayed a host alert');
set local role authenticated;
select pg_temp.nuser(1); select public.set_activity_comment_muted(pg_temp.nid(1000),true);
select pg_temp.nuser(6); insert into public.activity_likes(activity_id,user_id) values(pg_temp.nid(1000),pg_temp.nid(6));
select pg_temp.nuser(1); select public.set_activity_comment_muted(pg_temp.nid(1000),false);
select pg_temp.nassert(not exists(select 1 from public.activity_notifications where activity_id=pg_temp.nid(1000) and read_at is null),'Unmuting replayed queued host events');
select public.set_notification_preferences(false,true,true,'{}');
select pg_temp.nuser(7); insert into public.activity_likes(activity_id,user_id) values(pg_temp.nid(1000),pg_temp.nid(7));
select pg_temp.nuser(3); insert into public.activity_comments(id,activity_id,author_id,body) values(pg_temp.nid(2000),pg_temp.nid(1000),pg_temp.nid(3),'Master-disabled comment fixture.');
select pg_temp.nuser(1); select public.set_notification_preferences(true,true,true,'{}');
select pg_temp.nassert(not exists(select 1 from public.activity_notifications where activity_id=pg_temp.nid(1000) and read_at is null),'Master off/on replayed queued host events');
reset role;
select pg_temp.nassert(not exists(select 1 from private.activity_push_outbox q join public.activity_notifications n on n.id=q.notification_id where n.activity_id=pg_temp.nid(1000) and n.user_id=pg_temp.nid(1) and q.state in('pending','sending')),'Muted/master-disabled jobs remained deliverable');
select pg_temp.nassert(not exists(select 1 from public.activity_notifications where activity_id=pg_temp.nid(1000) and kind='activity_liked' and actor_id in(pg_temp.nid(6),pg_temp.nid(7))),'Muted or master-disabled host received new events');
select pg_temp.nassert(not exists(select 1 from public.activity_notifications where comment_id=pg_temp.nid(2000) and user_id=pg_temp.nid(1)),'Master-disabled host received a comment');

-- Changing discovery preferences consumes queued notices immediately, without backfill on re-enable.
set local role authenticated;
select pg_temp.nuser(2); select public.set_notification_preferences(true,false,true,'{}'); select public.set_notification_preferences(true,true,true,'{}');
select pg_temp.nassert((select bool_and(read_at is not null) from public.activity_notifications where activity_id=pg_temp.nid(1000) and kind='activity_created'),'Discovery toggle revived an old notification');
select pg_temp.nuser(1);
-- Legacy clients update only category; the BEFORE trigger derives categories.
update public.activities set category='Music',description='Updated category fixture' where id=pg_temp.nid(1000);
reset role;
select pg_temp.nassert(not exists(select 1 from public.activity_notifications where activity_id=pg_temp.nid(1000) and user_id=pg_temp.nid(7) and kind='activity_created'),'Category edit backfilled discovery');
select pg_temp.nassert((select read_at is not null from public.activity_notifications where activity_id=pg_temp.nid(1000) and user_id=pg_temp.nid(6) and kind='activity_created'),'Category preference mismatch retained unread discovery');

-- Fresh sources create every supported delivery kind. No real payload is printed.
set local role authenticated;
select pg_temp.nuser(1);
insert into public.activities(id,creator_id,title,category,categories,city,activity_date,start_time,end_time,max_people,is_phone_call)
values(pg_temp.nid(1002),pg_temp.nid(1),'Fresh notification fixture','Tennis',array['Tennis'],'Oslo',current_date+1,'14:00','15:00',12,true);
insert into public.participants(activity_id,user_id,role) values(pg_temp.nid(1002),pg_temp.nid(1),'host');
select pg_temp.nuser(2); insert into public.participants(activity_id,user_id) values(pg_temp.nid(1002),pg_temp.nid(2));
select pg_temp.nuser(3); insert into public.participants(activity_id,user_id) values(pg_temp.nid(1002),pg_temp.nid(3));
insert into public.activity_likes(activity_id,user_id) values(pg_temp.nid(1002),pg_temp.nid(3));
insert into public.activity_comments(id,activity_id,author_id,body) values(pg_temp.nid(2002),pg_temp.nid(1002),pg_temp.nid(3),'A fixture comment.');
select pg_temp.nuser(1); select public.update_activity(pg_temp.nid(1002),'{"description":"New fixture details"}');

insert into public.activities(id,creator_id,title,category,city,activity_date,start_time,end_time,max_people,is_phone_call)
values(pg_temp.nid(1003),pg_temp.nid(1),'Publication notification fixture','Walk','Oslo',current_date,'12:00','13:00',12,true);
insert into public.participants(activity_id,user_id) values(pg_temp.nid(1003),pg_temp.nid(1));
select pg_temp.nuser(2); insert into public.participants(activity_id,user_id) values(pg_temp.nid(1003),pg_temp.nid(2));
select public.confirm_meetup(pg_temp.nid(1003));
select pg_temp.nuser(1); select public.confirm_meetup(pg_temp.nid(1003)); select public.complete_activity(pg_temp.nid(1003));
-- Author 2 differs from host 1; an activity-host block still suppresses discovery.
select pg_temp.nuser(2);
insert into public.public_moments(id,activity_id,author_id,reflection,approved_by,is_published)
values(pg_temp.nid(2003),pg_temp.nid(1003),pg_temp.nid(2),'A jointly approved fixture story.',array[pg_temp.nid(1),pg_temp.nid(2)],true);
reset role;
select pg_temp.nassert((select not is_published and cardinality(approved_by)=1 from public.public_moments where id=pg_temp.nid(2003)),'Author bypassed publication consent');
select pg_temp.nassert(not exists(select 1 from public.activity_notifications where post_id=pg_temp.nid(2003) and kind='post_published'),'Draft post generated public notifications');
set local role authenticated;
select pg_temp.nuser(1); select public.approve_public_moment(pg_temp.nid(2003),(select content_revision from public.public_moments where id=pg_temp.nid(2003))); select public.approve_public_moment(pg_temp.nid(2003),(select content_revision from public.public_moments where id=pg_temp.nid(2003)));
reset role;
select pg_temp.nassert((select array_agg(user_id order by user_id)=array[pg_temp.nid(1),pg_temp.nid(3),pg_temp.nid(4),pg_temp.nid(6),pg_temp.nid(7),pg_temp.nid(10),pg_temp.nid(11),pg_temp.nid(12)]
  from public.activity_notifications where post_id=pg_temp.nid(2003) and kind='post_published' and user_id::text like '98766000-%'),'Published-post fanout/once-only/author/type/master/host-block filtering failed');
select pg_temp.nassert((select count(distinct event_id)=1 from public.activity_notifications where post_id=pg_temp.nid(2003) and kind='post_published'),'Repeat approval duplicated publication events');
-- Likes on completed activities remain eligible; ended/cancelled activities do not.
set local role authenticated;
select pg_temp.nuser(4); insert into public.activity_likes(activity_id,user_id) values(pg_temp.nid(1003),pg_temp.nid(4));
select pg_temp.nuser(1);
select pg_temp.nassert(exists(select 1 from public.activity_notifications where activity_id=pg_temp.nid(1003) and kind='activity_liked' and actor_id=pg_temp.nid(4)),'Completed activity like did not notify host');
select public.mark_activity_discovery_read(pg_temp.nid(1002),'infinity');
select pg_temp.nassert(exists(select 1 from public.activity_notifications where post_id=pg_temp.nid(2003) and kind='post_published' and read_at is null),'Activity read consumed post notification');
select public.mark_post_notifications_read(pg_temp.nid(2003),'-infinity');
select pg_temp.nassert(exists(select 1 from public.activity_notifications where post_id=pg_temp.nid(2003) and kind='post_published' and read_at is null),'Post cutoff consumed newer publication');
do $$ begin
  begin insert into public.activity_notifications(user_id,activity_id,actor_id,created_at,kind,summary,event_id)
    values(pg_temp.nid(1),pg_temp.nid(1002),pg_temp.nid(2),now(),'activity_joined','Forged',gen_random_uuid()); raise exception 'Forged notification accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $$ declare payload jsonb; kinds text[]; begin
  payload:=public.claim_activity_push(array['android','ios'],100);
  select array_agg(distinct x->>'kind' order by x->>'kind') into kinds from jsonb_array_elements(payload)x where x->>'activity_id' in(pg_temp.nid(1002)::text,pg_temp.nid(1003)::text);
  perform pg_temp.nassert(kinds=array['activity_created','activity_joined','activity_liked','activity_updated','comment','post_published'],'Push payload omitted a supported event kind');
  perform pg_temp.nassert(not exists(select 1 from jsonb_array_elements(payload)x where x->>'activity_id' in(pg_temp.nid(1002)::text,pg_temp.nid(1003)::text)
    and (coalesce(x->>'body','')='' or (x->>'kind'='post_published' and x->>'post_id'<>pg_temp.nid(2003)::text))),'Push payload missing readable body or post destination');
end $$;
reset role;
-- Block after queueing suppresses both directions and cannot replay on unblock.
set local role authenticated;
select pg_temp.nuser(1);
select public.mark_post_notifications_read(pg_temp.nid(2003),'infinity');
select pg_temp.nassert((select read_at is not null from public.activity_notifications where post_id=pg_temp.nid(2003) and kind='post_published'),'Post read did not consume its own notice');
select pg_temp.nassert(exists(select 1 from public.activity_notifications where activity_id=pg_temp.nid(1003) and kind='activity_liked' and read_at is null),'Post read consumed host engagement');
select pg_temp.nuser(1); insert into public.blocked_users(blocker_id,blocked_id) values(pg_temp.nid(1),pg_temp.nid(3));
delete from public.blocked_users where blocker_id=pg_temp.nid(1) and blocked_id=pg_temp.nid(3);
select pg_temp.nassert(not exists(select 1 from public.activity_notifications where activity_id=pg_temp.nid(1002) and actor_id=pg_temp.nid(3) and read_at is null),'Unblock revived actor notifications');
select public.end_meetup(pg_temp.nid(1002));
select pg_temp.nuser(4); insert into public.activity_likes(activity_id,user_id) values(pg_temp.nid(1002),pg_temp.nid(4));
reset role;
select pg_temp.nassert(not exists(select 1 from public.activity_notifications where activity_id=pg_temp.nid(1002) and actor_id=pg_temp.nid(4) and kind='activity_liked'),'Cancelled activity like notified host');
select pg_temp.nassert(not exists(select 1 from private.activity_push_outbox q join public.activity_notifications n on n.id=q.notification_id where n.activity_id=pg_temp.nid(1002) and n.kind in('activity_liked','activity_joined','activity_created') and q.state in('pending','sending')),'Cancellation retained queued engagement/discovery delivery');

-- Preferences and all related notifications/delivery jobs cascade with account deletion.
-- Cover both guest-authored stories on the deleted host's activity and the
-- deleted author's stories on someone else's surviving activity.
set local role authenticated;
select pg_temp.nuser(2);
insert into public.activities(id,creator_id,title,category,city,activity_date,start_time,end_time,max_people,is_phone_call)
values(pg_temp.nid(1004),pg_temp.nid(2),'Other host deletion fixture','Walk','Oslo',current_date,'12:00','13:00',12,true);
insert into public.participants(activity_id,user_id) values(pg_temp.nid(1004),pg_temp.nid(2));
select pg_temp.nuser(1); insert into public.participants(activity_id,user_id) values(pg_temp.nid(1004),pg_temp.nid(1));
select public.confirm_meetup(pg_temp.nid(1004));
select pg_temp.nuser(2); select public.confirm_meetup(pg_temp.nid(1004)); select public.complete_activity(pg_temp.nid(1004));
select pg_temp.nuser(1);
insert into public.public_moments(id,activity_id,author_id,reflection) values(pg_temp.nid(2004),pg_temp.nid(1004),pg_temp.nid(1),'An authored deletion fixture.');
select pg_temp.nuser(2); select public.approve_public_moment(pg_temp.nid(2004),(select content_revision from public.public_moments where id=pg_temp.nid(2004)));
reset role;
select set_config('request.jwt.claims','{}',true);
delete from auth.users where id=pg_temp.nid(1);
select pg_temp.nassert(not exists(select 1 from public.notification_preferences where user_id=pg_temp.nid(1)),'Deleted account preferences remained');
select pg_temp.nassert(not exists(select 1 from public.activity_notifications where user_id=pg_temp.nid(1) or actor_id=pg_temp.nid(1) or activity_id in(pg_temp.nid(1000),pg_temp.nid(1002),pg_temp.nid(1003))),'Deleted account/source notifications remained');
select pg_temp.nassert(not exists(select 1 from private.activity_push_devices where user_id=pg_temp.nid(1)),'Deleted account push device remained');
select pg_temp.nassert(not exists(select 1 from private.activity_push_outbox where recipient_id=pg_temp.nid(1)),'Deleted account push jobs remained');
select pg_temp.nassert(exists(select 1 from public.notification_preferences where user_id=pg_temp.nid(2)),'Deletion removed another account preferences');
select pg_temp.nassert(exists(select 1 from public.activities where id=pg_temp.nid(1004)),'Author deletion removed another host activity');
select pg_temp.nassert(not exists(select 1 from public.public_moments where id in(pg_temp.nid(2003),pg_temp.nid(2004))),'Host or author deletion retained a doomed story');
select pg_temp.nassert(not exists(select 1 from public.activity_notifications where post_id in(pg_temp.nid(2003),pg_temp.nid(2004))),'Post deletion retained publication notices');
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$ begin
  begin perform public.get_notification_preferences(); raise exception 'Anonymous preferences RPC allowed'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.notification_preferences; raise exception 'Anonymous preferences read allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'PASS: default preferences, scoped settings/read RPCs, category OR matching, host like/join dedupe, withdrawal/mute/block/master cancellation, new-activity fanout, consent-gated published posts, six-kind push payloads and deletion cascades; fixtures rolled back and no real alerts sent.' as result;
