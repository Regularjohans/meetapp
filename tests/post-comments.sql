begin;
-- Synthetic accounts only; disable physical delivery and roll back every change.
alter table public.activity_notifications disable trigger dispatch_activity_push;
select set_config('request.jwt.claim.sub','',true);
select set_config('request.jwt.claims','{}',true);
create function pg_temp.cid(n integer) returns uuid language sql immutable as $$ select ('98769000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
create function pg_temp.cuser(n integer) returns text language sql as $$ select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.cid(n),'role','authenticated')::text,true) $$;
create function pg_temp.cassert(ok boolean,message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception '%',message; end if; end $$;
create temp table comment_state(name text primary key,value uuid);
grant all on comment_state to authenticated;
insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
select pg_temp.cid(n),'authenticated','authenticated','post-comments-'||n||'@example.invalid','{"provider":"google","providers":["google"]}'::jsonb,'{}'::jsonb from generate_series(1,4)n;
insert into public.profiles(id,display_name,home_city) select pg_temp.cid(n),'Comment fixture '||n,'Oslo' from generate_series(1,4)n;
insert into public.activities(id,creator_id,title,category,city,activity_date,start_time,end_time,max_people,is_phone_call)
values(pg_temp.cid(100),pg_temp.cid(1),'Post comments fixture','Phone Call','Oslo',current_date,'12:00','13:00',4,true);
insert into public.participants(activity_id,user_id) select pg_temp.cid(100),pg_temp.cid(n) from generate_series(1,2)n;
update public.participants set status='checked_in',checked_in_at=now(),met_confirmed_at=now() where activity_id=pg_temp.cid(100);
update public.activities set status='completed',completed_at=now() where id=pg_temp.cid(100);
set local role authenticated;
select pg_temp.cuser(1);
insert into public.public_moments(id,activity_id,author_id,reflection) values(pg_temp.cid(200),pg_temp.cid(100),pg_temp.cid(1),'Original shared experience.');
insert into comment_state select 'original',content_revision from public.public_moments where id=pg_temp.cid(200);
select pg_temp.cuser(3);
do $$ begin
  begin insert into public.post_comments(post_id,author_id,body) values(pg_temp.cid(200),pg_temp.cid(3),'Cannot comment on draft'); raise exception 'Draft accepted a public comment';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.cuser(2);
select public.approve_public_moment(pg_temp.cid(200),(select value from comment_state where name='original'));
select pg_temp.cuser(3);
insert into public.post_comments(id,post_id,author_id,body) values(pg_temp.cid(300),pg_temp.cid(200),pg_temp.cid(3),'  Hello everyone.  ');
select pg_temp.cassert((select body='Hello everyone.' from public.post_comments where id=pg_temp.cid(300)),'Comment body not trimmed');
do $$ begin
  begin insert into public.post_comments(post_id,author_id,body) values(pg_temp.cid(200),pg_temp.cid(1),'Spoofed author'); raise exception 'Comment author spoof accepted';
  exception when insufficient_privilege then null; end;
  begin insert into public.post_comments(post_id,author_id,body) values(pg_temp.cid(200),pg_temp.cid(3),' '); raise exception 'Empty comment accepted';
  exception when check_violation then null; end;
  begin update public.post_comments set post_id=pg_temp.cid(201) where id=pg_temp.cid(300); raise exception 'Comment reassignment accepted';
  exception when insufficient_privilege then null; end;
  begin perform public.update_public_moment(pg_temp.cid(200),'Not my post',(select value from comment_state where name='original')); raise exception 'Nonauthor edited post';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.cuser(4);
select pg_temp.cassert((select count(*) from public.post_comments where post_id=pg_temp.cid(200))=1,'Nonparticipant cannot read comments');
with deleted as(delete from public.post_comments where id=pg_temp.cid(300) returning id)
select pg_temp.cassert((select count(*) from deleted)=0,'Nonowner deleted comment');
insert into public.content_reports(reporter_id,target_type,target_id,reason,details)
values(pg_temp.cid(4),'post_comment',pg_temp.cid(300)::text,'other','Synthetic report fixture');
insert into public.blocked_users(blocker_id,blocked_id) values(pg_temp.cid(4),pg_temp.cid(3));
select pg_temp.cassert(not exists(select 1 from public.post_comments where post_id=pg_temp.cid(200)),'Blocked comment remains visible');
delete from public.blocked_users where blocker_id=pg_temp.cid(4) and blocked_id=pg_temp.cid(3);
select pg_temp.cuser(3);
insert into public.blocked_users(blocker_id,blocked_id) values(pg_temp.cid(3),pg_temp.cid(4));
select pg_temp.cuser(4);
select pg_temp.cassert(not exists(select 1 from public.post_comments where post_id=pg_temp.cid(200)),'Reverse block ignored');
select pg_temp.cuser(1);
insert into public.blocked_users(blocker_id,blocked_id) values(pg_temp.cid(1),pg_temp.cid(4));
select pg_temp.cuser(4);
do $$ begin
  begin insert into public.post_comments(post_id,author_id,body) values(pg_temp.cid(200),pg_temp.cid(4),'Blocked writer'); raise exception 'Blocked writer commented';
  exception when insufficient_privilege then null; end;
end $$;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$ begin
  begin perform 1 from public.post_comments; raise exception 'Anonymous comments read accepted';
  exception when insufficient_privilege then null; end;
  begin insert into public.post_comments(post_id,author_id,body) values(pg_temp.cid(200),pg_temp.cid(3),'Anonymous'); raise exception 'Anonymous comment accepted';
  exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
select pg_temp.cuser(1);
select public.update_public_moment(pg_temp.cid(200),'  Original shared experience.  ',(select value from comment_state where name='original'));
select pg_temp.cassert((select is_published and content_revision=(select value from comment_state where name='original') from public.public_moments where id=pg_temp.cid(200)),'Unchanged save withdrew post');
select public.update_public_moment(pg_temp.cid(200),'A revised shared experience.',(select value from comment_state where name='original'));
insert into comment_state select 'revised',content_revision from public.public_moments where id=pg_temp.cid(200);
select pg_temp.cassert((select not is_published and published_at is null and approved_by=array[pg_temp.cid(1)] and cardinality(declined_by)=0 from public.public_moments where id=pg_temp.cid(200)),'Published edit did not reset consent');
select pg_temp.cassert((select value from comment_state where name='revised')<>(select value from comment_state where name='original'),'Revision unchanged after edit');
select pg_temp.cassert(not exists(select 1 from public.post_comments where post_id=pg_temp.cid(200)),'Draft comments visible to author');
do $$ begin
  begin update public.public_moments set is_published=true where id=pg_temp.cid(200); raise exception 'Direct publication accepted';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.cuser(3);
select pg_temp.cassert(not exists(select 1 from public.public_moments where id=pg_temp.cid(200)),'Edited draft leaked to outsider');
select pg_temp.cassert(not exists(select 1 from public.post_comments where post_id=pg_temp.cid(200)),'Draft comments leaked to outsider');
select pg_temp.cuser(2);
select pg_temp.cassert(exists(select 1 from public.activity_notifications where post_id=pg_temp.cid(200) and kind='post_approval_requested' and event_id=(select value from comment_state where name='revised') and read_at is null),'Fresh approval request missing');
do $$ begin
  begin perform public.approve_public_moment(pg_temp.cid(200),(select value from comment_state where name='original')); raise exception 'Old preview approval accepted';
  exception when serialization_failure then null; end;
end $$;
select public.approve_public_moment(pg_temp.cid(200),(select value from comment_state where name='revised'));
select pg_temp.cuser(3);
select pg_temp.cassert((select count(*) from public.post_comments where post_id=pg_temp.cid(200))=1,'Comments not retained after reapproval');
insert into public.post_comments(id,post_id,author_id,body) values(pg_temp.cid(301),pg_temp.cid(200),pg_temp.cid(3),'Remove my own comment');
with deleted as(delete from public.post_comments where id=pg_temp.cid(301) returning id)
select pg_temp.cassert((select count(*) from deleted)=1,'Comment author cannot remove it');
select pg_temp.cuser(1);
select public.update_public_moment(pg_temp.cid(200),'Pending removal fixture.',(select value from comment_state where name='revised'));
with deleted as(delete from public.public_moments where id=pg_temp.cid(200) returning id)
select pg_temp.cassert((select count(*) from deleted)=1,'Author cannot remove edited pending post');
reset role;
select pg_temp.cassert(not exists(select 1 from public.post_comments where post_id=pg_temp.cid(200)),'Post removal did not cascade comments');
select pg_temp.cassert((select status='completed' from public.activities where id=pg_temp.cid(100)),'Meetup history changed');
select pg_temp.cassert((select count(*) from public.participants where activity_id=pg_temp.cid(100))=2,'Participants changed');
rollback;
select 'PASS: authenticated public post comments, ownership, blocks, moderation target, hidden drafts, published edits and revision-bound reapproval, cascade removal; all synthetic fixtures rolled back.' as result;
