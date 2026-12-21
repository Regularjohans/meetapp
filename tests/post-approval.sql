begin;
-- Synthetic rollback fixture. No HTTP dispatch or physical phone notifications.
alter table public.activity_notifications disable trigger dispatch_activity_push;
select set_config('request.jwt.claim.sub','',true);
select set_config('request.jwt.claims','{}',true);
create function pg_temp.pid(n integer) returns uuid language sql immutable as $$ select ('98767000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
create function pg_temp.puser(n integer) returns text language sql as $$ select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.pid(n),'role','authenticated')::text,true) $$;
create function pg_temp.passert(ok boolean,message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception '%',message; end if; end $$;
create temp table approval_state(name text primary key,value uuid);
grant all on approval_state to authenticated,service_role;
insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
select pg_temp.pid(n),'authenticated','authenticated','post-approval-'||n||'@example.invalid','{"provider":"google","providers":["google"]}'::jsonb,'{}'::jsonb from generate_series(1,9)n;
insert into public.profiles(id,display_name,home_city) select pg_temp.pid(n),'Approval fixture '||n,'Oslo' from generate_series(1,9)n;
insert into public.activities(id,creator_id,title,category,city,activity_date,start_time,end_time,max_people,is_phone_call)
values(pg_temp.pid(100),pg_temp.pid(1),'Shared experience fixture','Phone Call','Oslo',current_date,'12:00','13:00',12,true);
insert into public.participants(activity_id,user_id) select pg_temp.pid(100),pg_temp.pid(n) from generate_series(1,8)n;
update public.participants set status='checked_in',checked_in_at=now(),met_confirmed_at=now() where activity_id=pg_temp.pid(100) and user_id<>pg_temp.pid(8);
update public.activities set status='completed',completed_at=now() where id=pg_temp.pid(100);
set local role authenticated;
select pg_temp.puser(1); select public.register_push_device('ios','post-approval-host-'||repeat('a',40));
select pg_temp.puser(3); select public.set_activity_comment_muted(pg_temp.pid(100),true);
select pg_temp.puser(4); select public.set_notification_preferences(false,true,true,'{}');
select pg_temp.puser(5); insert into public.blocked_users(blocker_id,blocked_id) values(pg_temp.pid(5),pg_temp.pid(2));
select pg_temp.puser(6); select public.set_notification_preferences(true,true,false,'{}'); select public.register_push_device('android','post-approval-guest-'||repeat('b',40));
select pg_temp.puser(7); insert into public.blocked_users(blocker_id,blocked_id) values(pg_temp.pid(7),pg_temp.pid(1));
select pg_temp.puser(2);
insert into public.public_moments(id,activity_id,author_id,reflection,approved_by,declined_by,is_published)
values(pg_temp.pid(200),pg_temp.pid(100),pg_temp.pid(2),'Private first revision.',array[pg_temp.pid(1),pg_temp.pid(2)],array[pg_temp.pid(3)],true);
insert into approval_state select 'first',content_revision from public.public_moments where id=pg_temp.pid(200);
select pg_temp.passert((select approved_by=array[pg_temp.pid(2)] and cardinality(declined_by)=0 and not is_published and not location_confirmed from public.public_moments where id=pg_temp.pid(200)),'Insertion forged approvals/publication or lost phone confirmation');
reset role;
select pg_temp.passert((select array_agg(user_id order by user_id)=array[pg_temp.pid(1),pg_temp.pid(6)] from public.activity_notifications where post_id=pg_temp.pid(200) and kind='post_approval_requested'),'Private request recipients violated participant/master/mute/author/host-block rules');
select pg_temp.passert(not exists(select 1 from public.activity_notifications where post_id=pg_temp.pid(200) and kind='post_published'),'Draft broadcast publicly');
select pg_temp.passert((select bool_and(event_id=(select value from approval_state where name='first') and summary='Review a shared experience.') from public.activity_notifications where post_id=pg_temp.pid(200)),'Request payload exposed text or lost revision');
set local role authenticated;
select pg_temp.puser(8);
select pg_temp.passert(not exists(select 1 from public.public_moments where id=pg_temp.pid(200)),'Unconfirmed joined person can read private draft');
do $$ begin
  begin perform public.approve_public_moment(pg_temp.pid(200),(select value from approval_state where name='first')); raise exception 'Nonparticipant approved'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.puser(9);
select pg_temp.passert(not exists(select 1 from public.public_moments where id=pg_temp.pid(200)),'Outsider can read draft');
select pg_temp.passert(not exists(select 1 from public.activity_notifications where post_id=pg_temp.pid(200)),'Outsider can read private approval requests');
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select pg_temp.passert(not exists(select 1 from public.public_moments where id=pg_temp.pid(200)),'Anonymous draft access');
set local role authenticated;
select pg_temp.puser(1);
select pg_temp.passert((select reflection='Private first revision.' from public.public_moments where id=pg_temp.pid(200)),'Participant cannot preview full private text');
do $$ begin
  begin perform public.approve_public_moment(pg_temp.pid(200)); raise exception 'Legacy unbound approval succeeded'; exception when serialization_failure then null; end;
  begin perform private.approve_moment_body(pg_temp.pid(200)); raise exception 'Old private consent body callable'; exception when insufficient_privilege then null; end;
  begin update public.public_moments set approved_by=array[pg_temp.pid(1),pg_temp.pid(2)] where id=pg_temp.pid(200); raise exception 'Direct consent update allowed'; exception when insufficient_privilege then null; end;
  begin update public.public_moments set reflection='Changed without revision' where id=pg_temp.pid(200); raise exception 'Direct content update allowed'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.puser(6);
select public.decline_public_moment(pg_temp.pid(200),(select value from approval_state where name='first'));
select public.decline_public_moment(pg_temp.pid(200),(select value from approval_state where name='first'));
select pg_temp.puser(1);
do $$ begin
  begin perform public.approve_public_moment(pg_temp.pid(200),(select value from approval_state where name='first')); raise exception 'Declined revision published'; exception when invalid_parameter_value then null; end;
end $$;
reset role;
select pg_temp.passert((select not is_published and declined_by=array[pg_temp.pid(6)] from public.public_moments where id=pg_temp.pid(200)),'Decline lost or published post');
select pg_temp.passert(not exists(select 1 from private.activity_push_outbox q join public.activity_notifications n on n.id=q.notification_id where n.post_id=pg_temp.pid(200) and q.state in('pending','sending')),'Decline left queued private request deliverable');

set local role authenticated;
select pg_temp.puser(2);
select public.update_public_moment(pg_temp.pid(200),'Private revised experience.',(select value from approval_state where name='first'));
insert into approval_state select 'second',content_revision from public.public_moments where id=pg_temp.pid(200);
select pg_temp.passert((select content_revision<>(select value from approval_state where name='first') and approved_by=array[pg_temp.pid(2)] and cardinality(declined_by)=0 from public.public_moments where id=pg_temp.pid(200)),'Author edit did not reset approval/decline/revision');
select public.update_public_moment(pg_temp.pid(200),'  Private revised experience.  ',(select value from approval_state where name='second'));
select pg_temp.passert((select content_revision=(select value from approval_state where name='second') from public.public_moments where id=pg_temp.pid(200)),'No-op edit changed revision');
do $$ begin
  begin perform public.update_public_moment(pg_temp.pid(200),'Stale author edit',(select value from approval_state where name='first')); raise exception 'Stale author edit accepted'; exception when serialization_failure then null; end;
end $$;
select pg_temp.puser(1);
do $$ begin
  begin perform public.approve_public_moment(pg_temp.pid(200),(select value from approval_state where name='first')); raise exception 'Stale preview approved new text'; exception when serialization_failure then null; end;
  begin perform public.decline_public_moment(pg_temp.pid(200),(select value from approval_state where name='first')); raise exception 'Stale preview declined new text'; exception when serialization_failure then null; end;
  begin perform public.update_public_moment(pg_temp.pid(200),'Not author',(select value from approval_state where name='second')); raise exception 'Participant edited author text'; exception when insufficient_privilege then null; end;
end $$;
select public.mark_post_notifications_read(pg_temp.pid(200),'infinity');
select pg_temp.passert((select count(*)=1 from public.activity_notifications where post_id=pg_temp.pid(200) and read_at is null),'Published-post read cleared private approval');
select public.mark_post_approval_requests_read(pg_temp.pid(200),'-infinity');
select pg_temp.passert((select count(*)=1 from public.activity_notifications where post_id=pg_temp.pid(200) and read_at is null),'Read cutoff cleared newer private request');
select public.approve_public_moment(pg_temp.pid(200),(select value from approval_state where name='second'));
select public.approve_public_moment(pg_temp.pid(200),(select value from approval_state where name='second'));
reset role;
select pg_temp.passert((select count(*)=4 from public.activity_notifications where post_id=pg_temp.pid(200) and kind='post_approval_requested'),'Retry/no-op duplicated private approval request');
select pg_temp.passert((select not is_published from public.public_moments where id=pg_temp.pid(200)),'Published without every required approval');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $$ declare payload jsonb; matches jsonb; begin
  payload:=public.claim_activity_push(array['android','ios'],100);
  select coalesce(jsonb_agg(x),'[]') into matches from jsonb_array_elements(payload)x where x->>'post_id'=pg_temp.pid(200)::text;
  perform pg_temp.passert(jsonb_array_length(matches)=1,'Private request claim recipient mismatch');
  perform pg_temp.passert(matches->0->>'kind'='post_approval_requested' and matches->0->>'body'='Review a shared experience' and matches->0->>'activity_id'=pg_temp.pid(100)::text,'Private request payload leaked text or lost destination');
end $$;
reset role;
set local role authenticated;
select pg_temp.puser(6); select public.set_notification_preferences(false,true,false,'{}'); select public.set_notification_preferences(true,true,false,'{}');
select pg_temp.passert(not exists(select 1 from public.activity_notifications where post_id=pg_temp.pid(200) and read_at is null),'Master reenable revived private request');
select pg_temp.puser(2);
select public.update_public_moment(pg_temp.pid(200),'Final approved experience.',(select value from approval_state where name='second'));
insert into approval_state select 'third',content_revision from public.public_moments where id=pg_temp.pid(200);
select pg_temp.puser(5); delete from public.blocked_users where blocker_id=pg_temp.pid(5) and blocked_id=pg_temp.pid(2);
select pg_temp.puser(7); delete from public.blocked_users where blocker_id=pg_temp.pid(7) and blocked_id=pg_temp.pid(1);
do $$ declare n integer; begin
  foreach n in array array[1,3,4,5,6] loop perform pg_temp.puser(n); perform public.approve_public_moment(pg_temp.pid(200),(select value from approval_state where name='third')); end loop;
end $$;
select pg_temp.puser(7);
select pg_temp.passert((select not is_published from public.public_moments where id=pg_temp.pid(200)),'Published before final participant approval');
select public.approve_public_moment(pg_temp.pid(200),(select value from approval_state where name='third'));
select public.approve_public_moment(pg_temp.pid(200),(select value from approval_state where name='third'));
reset role;
select pg_temp.passert((select is_published and approved_by @> participant_ids and cardinality(declined_by)=0 from public.public_moments where id=pg_temp.pid(200)),'Unanimous current preview did not publish');
select pg_temp.passert((select count(distinct event_id)=1 from public.activity_notifications where post_id=pg_temp.pid(200) and kind='post_published'),'Published event retried or missing');
select pg_temp.passert(not exists(select 1 from public.activity_notifications where post_id=pg_temp.pid(200) and kind='post_approval_requested' and read_at is null),'Publication retained pending private requests');
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select pg_temp.passert((select reflection='Final approved experience.' from public.public_moments where id=pg_temp.pid(200)),'Existing published read access changed');
set local role authenticated;
select pg_temp.puser(2);
select public.update_public_moment(pg_temp.pid(200),'Changed public text',(select value from approval_state where name='third'));
select pg_temp.passert((select not is_published and published_at is null and approved_by=array[pg_temp.pid(2)] and content_revision<>(select value from approval_state where name='third') from public.public_moments where id=pg_temp.pid(200)),'Published edit did not withdraw and reset approval');
-- Deleting a declined participant scrubs their private response without publishing.
reset role;
select set_config('request.jwt.claims','{}',true);
insert into public.activities(id,creator_id,title,category,city,activity_date,start_time,end_time,max_people,is_phone_call)
values(pg_temp.pid(101),pg_temp.pid(1),'Private deletion meetup','Phone Call','Oslo',current_date,'12:00','13:00',12,true);
insert into public.participants(activity_id,user_id) select pg_temp.pid(101),pg_temp.pid(n) from generate_series(1,7)n;
update public.participants set status='checked_in',checked_in_at=now(),met_confirmed_at=now() where activity_id=pg_temp.pid(101);
update public.activities set status='completed',completed_at=now() where id=pg_temp.pid(101);
set local role authenticated;
select pg_temp.puser(2);
insert into public.public_moments(id,activity_id,author_id,reflection) values(pg_temp.pid(201),pg_temp.pid(101),pg_temp.pid(2),'Private deletion fixture.');
do $$ declare n integer; begin
  foreach n in array array[1,4,5,6,7] loop
    perform pg_temp.puser(n);
    perform public.approve_public_moment(pg_temp.pid(201),(select content_revision from public.public_moments where id=pg_temp.pid(201)));
  end loop;
end $$;
select pg_temp.puser(3);
select public.decline_public_moment(pg_temp.pid(201),(select content_revision from public.public_moments where id=pg_temp.pid(201)));
reset role;
select set_config('request.jwt.claims','{}',true);
delete from auth.users where id=pg_temp.pid(3);
select pg_temp.passert((select not is_published and not(pg_temp.pid(3)=any(participant_ids)) and cardinality(declined_by)=0 and approved_by @> participant_ids from public.public_moments where id=pg_temp.pid(201)),'Deleted participant retained decline or silently published private text');
delete from auth.users where id=pg_temp.pid(2);
select pg_temp.passert(not exists(select 1 from public.public_moments where id in(pg_temp.pid(200),pg_temp.pid(201))),'Author deletion retained posts');
select pg_temp.passert(not exists(select 1 from public.activity_notifications where post_id in(pg_temp.pid(200),pg_temp.pid(201))),'Deleted posts retained private/public notices');
select pg_temp.passert(exists(select 1 from public.activities where id=pg_temp.pid(100)),'Author deletion removed another host activity');
rollback;
select 'PASS: participant-only private previews/requests, revision-bound consent, decline/edit reset, stale and forged response rejection, private payloads, preferences/blocks/mutes, unanimous publication and deletion cascades; all fixtures rolled back.' as result;
