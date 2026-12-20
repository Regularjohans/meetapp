begin;
alter table public.activity_notifications disable trigger dispatch_activity_push;
-- Synthetic accounts, never committed; no tokens or devices are registered.
insert into auth.users(id, aud, role, email, raw_app_meta_data, raw_user_meta_data)
select ('98761000-0000-4000-8000-00000000000'||n)::uuid,'authenticated','authenticated','comment-check-'||n||'@example.invalid','{"provider":"google","providers":["google"]}'::jsonb,'{}'::jsonb from generate_series(1,6)n;
insert into public.profiles(id,display_name,home_city)
select ('98761000-0000-4000-8000-00000000000'||n)::uuid,'Comment test '||n,'Oslo' from generate_series(1,6)n;
insert into public.activities(id,creator_id,title,category,city,meeting_spot,activity_date,start_time,end_time,max_people)
values('98761000-0000-4000-8000-000000000010','98761000-0000-4000-8000-000000000001','Comment integration fixture','Walk','Oslo','Test spot',current_date+1,'12:00','13:00',12);
insert into public.participants(activity_id,user_id,role,status)
select '98761000-0000-4000-8000-000000000010',('98761000-0000-4000-8000-00000000000'||n)::uuid,'guest','joined' from unnest(array[1,3,4,5,6])n;
update public.participants set status='left' where activity_id='98761000-0000-4000-8000-000000000010' and user_id='98761000-0000-4000-8000-000000000006';
insert into public.blocked_users(blocker_id,blocked_id) values('98761000-0000-4000-8000-000000000005','98761000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"98761000-0000-4000-8000-000000000004","role":"authenticated"}',true);
select public.set_activity_comment_muted('98761000-0000-4000-8000-000000000010',true);
select set_config('request.jwt.claims','{"sub":"98761000-0000-4000-8000-000000000002","role":"authenticated"}',true);
insert into public.activity_comments(id,activity_id,author_id,body) values('98761000-0000-4000-8000-000000000011','98761000-0000-4000-8000-000000000010','98761000-0000-4000-8000-000000000002','Where should we meet?');
do $$ declare n integer; begin
 select count(*) into n from public.activity_comments where id='98761000-0000-4000-8000-000000000011';
 if n<>1 then raise exception 'Nonparticipant cannot read own comment'; end if;
 select count(*) into n from public.activity_notifications where activity_id='98761000-0000-4000-8000-000000000010' and kind='comment';
 if n<>0 then raise exception 'Author can read other recipients notifications'; end if;
 begin
  update public.activity_comments set author_id='98761000-0000-4000-8000-000000000003' where id='98761000-0000-4000-8000-000000000011';
  raise exception 'Author reassignment allowed';
 exception when insufficient_privilege then null; end;
 begin
  update public.activity_comments set activity_id='98761000-0000-4000-8000-000000000010' where id='98761000-0000-4000-8000-000000000011';
  raise exception 'Activity reassignment permission allowed';
 exception when insufficient_privilege then null; end;
 begin
  insert into public.activity_notifications(user_id,activity_id,comment_id,actor_id,created_at) values('98761000-0000-4000-8000-000000000003','98761000-0000-4000-8000-000000000010','98761000-0000-4000-8000-000000000011','98761000-0000-4000-8000-000000000002',now());
  raise exception 'Caller forged notification';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ declare recipients uuid[]; begin
 select array_agg(user_id order by user_id) into recipients from public.activity_notifications where comment_id='98761000-0000-4000-8000-000000000011';
 if recipients is distinct from array['98761000-0000-4000-8000-000000000001'::uuid,'98761000-0000-4000-8000-000000000003'::uuid] then raise exception 'Incorrect fanout: %',recipients;end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"98761000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare n integer; begin
 update public.activity_comments set body='Not mine' where id='98761000-0000-4000-8000-000000000011'; get diagnostics n=row_count;
 if n<>0 then raise exception 'Other user edited comment';end if;
 delete from public.activity_comments where id='98761000-0000-4000-8000-000000000011';get diagnostics n=row_count;
 if n<>0 then raise exception 'Other user deleted comment';end if;
 select count(*) into n from public.activity_notifications where activity_id='98761000-0000-4000-8000-000000000010' and kind='comment';
 if n<>1 then raise exception 'Recipient cannot read own notification';end if;
 perform public.mark_activity_comments_read('98761000-0000-4000-8000-000000000010',(select created_at-interval '1 microsecond' from public.activity_comments where id='98761000-0000-4000-8000-000000000011'));
 if exists(select 1 from public.activity_notifications where activity_id='98761000-0000-4000-8000-000000000010' and kind='comment' and read_at is not null) then raise exception 'Read cutoff marked newer message';end if;
 perform public.mark_activity_comments_read('98761000-0000-4000-8000-000000000010',(select created_at from public.activity_comments where id='98761000-0000-4000-8000-000000000011'));
 if not exists(select 1 from public.activity_notifications where activity_id='98761000-0000-4000-8000-000000000010' and kind='comment' and read_at is not null) then raise exception 'Read cutoff failed';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"98761000-0000-4000-8000-000000000002","role":"authenticated"}',true);
update public.activity_comments set body='At the main entrance.' where id='98761000-0000-4000-8000-000000000011';
insert into public.activity_comments(id,activity_id,author_id,body) values('98761000-0000-4000-8000-000000000012','98761000-0000-4000-8000-000000000010','98761000-0000-4000-8000-000000000002','See you there.');
select set_config('request.jwt.claims','{"sub":"98761000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select public.mark_activity_comments_read('98761000-0000-4000-8000-000000000010',(select created_at from public.activity_comments where id='98761000-0000-4000-8000-000000000011'));
do $$ begin
 if not exists(select 1 from public.activity_notifications where comment_id='98761000-0000-4000-8000-000000000012' and read_at is null) then raise exception 'Concurrent newer comment was marked read';end if;
end $$;
update public.participants set status='left' where activity_id='98761000-0000-4000-8000-000000000010' and user_id='98761000-0000-4000-8000-000000000003';
select set_config('request.jwt.claims','{"sub":"98761000-0000-4000-8000-000000000002","role":"authenticated"}',true);
delete from public.activity_comments where id='98761000-0000-4000-8000-000000000011';
reset role;
do $$ begin
 if exists(select 1 from public.activity_notifications where comment_id='98761000-0000-4000-8000-000000000011') then raise exception 'Deletion failed notification cascade';end if;
 if exists(select 1 from public.activity_notifications where activity_id='98761000-0000-4000-8000-000000000010' and kind='comment' and user_id='98761000-0000-4000-8000-000000000003') then raise exception 'Leaving retained notifications';end if;
end $$;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$ begin
 begin perform 1 from public.activity_comments; raise exception 'Anonymous comments read allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
select 'PASS: authenticated public comments, atomic recipient fanout, ownership, private notifications, muted/blocked/left exclusion, cutoff reads and deletion cascade; all fixtures rolled back.' as result;
