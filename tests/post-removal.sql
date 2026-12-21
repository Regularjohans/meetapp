begin;
-- Synthetic data only; HTTP dispatch disabled and every change rolled back.
alter table public.activity_notifications disable trigger dispatch_activity_push;
select set_config('request.jwt.claim.sub','',true);
select set_config('request.jwt.claims','{}',true);
create function pg_temp.rid(n integer) returns uuid language sql immutable as $$ select ('98768000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
create function pg_temp.ruser(n integer) returns text language sql as $$ select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.rid(n),'role','authenticated')::text,true) $$;
create function pg_temp.rassert(ok boolean,message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception '%',message; end if; end $$;
insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
select pg_temp.rid(n),'authenticated','authenticated','post-removal-'||n||'@example.invalid','{"provider":"google","providers":["google"]}'::jsonb,'{}'::jsonb from generate_series(1,3)n;
insert into public.profiles(id,display_name,home_city) select pg_temp.rid(n),'Removal fixture '||n,'Oslo' from generate_series(1,3)n;
insert into public.activities(id,creator_id,title,category,city,activity_date,start_time,end_time,max_people,is_phone_call)
select pg_temp.rid(n),pg_temp.rid(1),'Removal fixture','Phone Call','Oslo',current_date,'12:00','13:00',4,true from generate_series(100,101)n;
insert into public.participants(activity_id,user_id) select pg_temp.rid(a),pg_temp.rid(u) from generate_series(100,101)a cross join generate_series(1,2)u;
update public.participants set status='checked_in',checked_in_at=now(),met_confirmed_at=now() where activity_id in(pg_temp.rid(100),pg_temp.rid(101));
update public.activities set status='completed',completed_at=now() where id in(pg_temp.rid(100),pg_temp.rid(101));
set local role authenticated;
select pg_temp.ruser(2); select public.register_push_device('ios','post-removal-fixture-'||repeat('a',40));
select pg_temp.ruser(1);
insert into public.public_moments(id,activity_id,author_id,reflection) values(pg_temp.rid(200),pg_temp.rid(100),pg_temp.rid(1),'Author removal fixture.');
select pg_temp.ruser(2);
select public.approve_public_moment(pg_temp.rid(200),(select content_revision from public.public_moments where id=pg_temp.rid(200)));
insert into public.public_moments(id,activity_id,author_id,reflection) values(pg_temp.rid(201),pg_temp.rid(101),pg_temp.rid(2),'Other author fixture.');
select pg_temp.ruser(1);
select public.approve_public_moment(pg_temp.rid(201),(select content_revision from public.public_moments where id=pg_temp.rid(201)));
reset role;
select pg_temp.rassert((select is_published from public.public_moments where id=pg_temp.rid(200)),'Removal target did not publish');
select pg_temp.rassert(exists(select 1 from public.activity_notifications where post_id=pg_temp.rid(200)),'Expected post notifications missing');
select pg_temp.rassert(exists(select 1 from private.activity_push_outbox q join public.activity_notifications n on n.id=q.notification_id where n.post_id=pg_temp.rid(200)),'Expected queued post delivery missing');
create temp table removal_notice_ids as select id from public.activity_notifications where post_id=pg_temp.rid(200);
set local role authenticated;
select pg_temp.ruser(2);
with removed as(delete from public.public_moments where id=pg_temp.rid(200) returning id)
select pg_temp.rassert((select count(*) from removed)=0,'Participant removed another author post');
select pg_temp.ruser(3);
with removed as(delete from public.public_moments where id=pg_temp.rid(200) returning id)
select pg_temp.rassert((select count(*) from removed)=0,'Outsider removed another author post');
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$ begin
  begin delete from public.public_moments where id=pg_temp.rid(200); raise exception 'Anonymous deletion privilege remains';
  exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
select pg_temp.ruser(1);
with removed as(delete from public.public_moments where id=pg_temp.rid(200) returning id)
select pg_temp.rassert((select count(*) from removed)=1,'Author cannot remove own published post');
with removed as(delete from public.public_moments where id=pg_temp.rid(201) returning id)
select pg_temp.rassert((select count(*) from removed)=0,'Activity host removed another author post');
reset role;
select pg_temp.rassert(not exists(select 1 from public.public_moments where id=pg_temp.rid(200)),'Removed post remains');
select pg_temp.rassert(not exists(select 1 from public.activity_notifications where post_id=pg_temp.rid(200)),'Post notifications did not cascade');
select pg_temp.rassert(not exists(select 1 from private.activity_push_outbox where notification_id in(select id from removal_notice_ids)),'Post delivery queue did not cascade');
select pg_temp.rassert(exists(select 1 from public.public_moments where id=pg_temp.rid(201) and is_published),'Another author post changed');
select pg_temp.rassert((select count(*) from public.activities where id in(pg_temp.rid(100),pg_temp.rid(101)) and status='completed')=2,'Meetup history changed');
select pg_temp.rassert((select count(*) from public.participants where activity_id in(pg_temp.rid(100),pg_temp.rid(101)))=4,'Meetup participants changed');
rollback;
select 'PASS: only author can remove published post; notices and queued deliveries cascade; other posts and meetup history preserved; all fixtures rolled back.' as result;
