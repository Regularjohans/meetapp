begin;
alter table public.activity_notifications disable trigger dispatch_activity_push;
insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
select ('98764000-0000-4000-8000-00000000000'||n)::uuid,'authenticated','authenticated','deletion-audit-'||n||'@example.invalid','{"provider":"google","providers":["google"]}'::jsonb,'{}'::jsonb from generate_series(1,3)n;
insert into public.profiles(id,display_name,home_city)
select ('98764000-0000-4000-8000-00000000000'||n)::uuid,'Deletion audit '||n,'Oslo' from generate_series(1,3)n;
insert into public.activities(id,creator_id,title,category,is_phone_call,city,activity_date,start_time,end_time,max_people,meeting_lat,meeting_lng) values
('98764000-0000-4000-8000-000000000010','98764000-0000-4000-8000-000000000001','Own activity','Phone Call',true,'Oslo',current_date,'12:00','13:00',12,59.9,10.7),
('98764000-0000-4000-8000-000000000020','98764000-0000-4000-8000-000000000002','Other activity','Phone Call',true,'Oslo',current_date,'12:00','13:00',12,null,null),
('98764000-0000-4000-8000-000000000021','98764000-0000-4000-8000-000000000002','Pending story activity','Phone Call',true,'Oslo',current_date,'12:00','13:00',12,null,null),
('98764000-0000-4000-8000-000000000022','98764000-0000-4000-8000-000000000002','Own story activity','Phone Call',true,'Oslo',current_date,'12:00','13:00',12,null,null);
insert into public.participants(activity_id,user_id)
select '98764000-0000-4000-8000-000000000020',('98764000-0000-4000-8000-00000000000'||n)::uuid from generate_series(1,2)n;
insert into public.participants(activity_id,user_id)
select '98764000-0000-4000-8000-000000000021',('98764000-0000-4000-8000-00000000000'||n)::uuid from generate_series(1,3)n;
insert into public.participants(activity_id,user_id)
select '98764000-0000-4000-8000-000000000022',('98764000-0000-4000-8000-00000000000'||n)::uuid from generate_series(1,2)n;
update public.participants set status='checked_in',checked_in_at=now(),met_confirmed_at=now() where activity_id in ('98764000-0000-4000-8000-000000000020','98764000-0000-4000-8000-000000000021','98764000-0000-4000-8000-000000000022');
update public.activities set status='completed',completed_at=now() where id in ('98764000-0000-4000-8000-000000000020','98764000-0000-4000-8000-000000000021','98764000-0000-4000-8000-000000000022');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"98764000-0000-4000-8000-000000000002","role":"authenticated"}',true);
insert into public.public_moments(id,activity_id,author_id,reflection) values('98764000-0000-4000-8000-000000000030','98764000-0000-4000-8000-000000000020','98764000-0000-4000-8000-000000000002','A shared conversation.');
insert into public.public_moments(id,activity_id,author_id,reflection) values('98764000-0000-4000-8000-000000000031','98764000-0000-4000-8000-000000000021','98764000-0000-4000-8000-000000000002','Still awaiting one approval.');
do $$ begin
 begin update public.public_moments set participant_ids=array['98764000-0000-4000-8000-000000000002'::uuid] where id='98764000-0000-4000-8000-000000000030'; raise exception 'Client removed story participant';
 exception when insufficient_privilege then null; end;
 begin perform private.scrub_deleted_profile_story_references(); raise exception 'Cleanup callable by client'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"98764000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select public.approve_public_moment('98764000-0000-4000-8000-000000000031',(select content_revision from public.public_moments where id='98764000-0000-4000-8000-000000000031'));
select set_config('request.jwt.claims','{"sub":"98764000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select public.approve_public_moment('98764000-0000-4000-8000-000000000030',(select content_revision from public.public_moments where id='98764000-0000-4000-8000-000000000030'));
insert into public.public_moments(id,activity_id,author_id,reflection) values('98764000-0000-4000-8000-000000000032','98764000-0000-4000-8000-000000000022','98764000-0000-4000-8000-000000000001','Own story to remove.');
insert into public.activity_comments(id,activity_id,author_id,body) values('98764000-0000-4000-8000-000000000040','98764000-0000-4000-8000-000000000020','98764000-0000-4000-8000-000000000001','Thanks for the conversation.');
insert into public.activity_likes(activity_id,user_id) values('98764000-0000-4000-8000-000000000020','98764000-0000-4000-8000-000000000001');
select public.set_activity_comment_muted('98764000-0000-4000-8000-000000000020',false);
select public.register_push_device('ios',repeat('0',64));
reset role;
select set_config('request.jwt.claims','{}',true);
insert into public.apple_signin_tokens(user_id,client_id,refresh_token) values('98764000-0000-4000-8000-000000000001','fixture-client','fixture-token');
update public.activities set title='Changed other activity' where id='98764000-0000-4000-8000-000000000020';
delete from auth.users where id='98764000-0000-4000-8000-000000000001';
create temp table deletion_results as select jsonb_build_object(
 'remaining_profile',(select count(*) from public.profiles where id='98764000-0000-4000-8000-000000000001'),
 'remaining_owned_activity_pin',(select count(*) from public.activities where creator_id='98764000-0000-4000-8000-000000000001'),
 'remaining_comments',(select count(*) from public.activity_comments where author_id='98764000-0000-4000-8000-000000000001'),
 'remaining_likes',(select count(*) from public.activity_likes where user_id='98764000-0000-4000-8000-000000000001'),
 'remaining_preferences',(select count(*) from public.activity_comment_preferences where user_id='98764000-0000-4000-8000-000000000001'),
 'remaining_notifications',(select count(*) from public.activity_notifications where user_id='98764000-0000-4000-8000-000000000001' or actor_id='98764000-0000-4000-8000-000000000001'),
 'remaining_push_devices',(select count(*) from private.activity_push_devices where user_id='98764000-0000-4000-8000-000000000001'),
 'remaining_push_jobs',(select count(*) from private.activity_push_outbox where recipient_id='98764000-0000-4000-8000-000000000001'),
 'remaining_apple_token',(select count(*) from public.apple_signin_tokens where user_id='98764000-0000-4000-8000-000000000001'),
 'shared_story_retains_deleted_participant',(select count(*) from public.public_moments where '98764000-0000-4000-8000-000000000001'=any(participant_ids)),
 'shared_story_retains_deleted_approval',(select count(*) from public.public_moments where '98764000-0000-4000-8000-000000000001'=any(approved_by))
) as deletion_audit;
do $$ declare result jsonb; begin
 select deletion_audit into result from deletion_results;
 if exists(select 1 from jsonb_each_text(result) where value<>'0') then raise exception 'Account deletion retained user data: %',result; end if;
 if exists(select 1 from public.public_moments where author_id='98764000-0000-4000-8000-000000000001') then raise exception 'Authored story retained'; end if;
 if not exists(select 1 from public.public_moments where id='98764000-0000-4000-8000-000000000030' and reflection='A shared conversation.' and is_published and published_at is not null and participant_ids=array['98764000-0000-4000-8000-000000000002'::uuid] and approved_by=participant_ids) then raise exception 'Other author published content or consent history lost'; end if;
 if not exists(select 1 from public.public_moments where id='98764000-0000-4000-8000-000000000031' and not is_published and published_at is null and cardinality(participant_ids)=2 and approved_by @> participant_ids) then raise exception 'Account deletion silently published a pending story'; end if;
 if (select count(*) from public.activities where id in ('98764000-0000-4000-8000-000000000020','98764000-0000-4000-8000-000000000021') and status='completed')<>2 then raise exception 'Account deletion changed other activities'; end if;
end $$;
-- Remaining participants may still explicitly approve; deletion itself never grants publication.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"98764000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select public.approve_public_moment('98764000-0000-4000-8000-000000000031',(select content_revision from public.public_moments where id='98764000-0000-4000-8000-000000000031'));
reset role;
do $$ begin
 if not exists(select 1 from public.public_moments where id='98764000-0000-4000-8000-000000000031' and is_published) then raise exception 'Remaining participants cannot approve'; end if;
end $$;
rollback;
select 'PASS: auth deletion removes profile, owned pin/activity, comments, likes, notifications/preferences, push jobs/devices, Apple tokens and shared-story UUID references; other authors content/publication and lifecycle preserved; all fixtures rolled back.' as result;
