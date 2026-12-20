-- Integration checks against the real schema, with every fixture rolled back.
begin;
alter table public.activity_notifications disable trigger dispatch_activity_push;
select set_config('test.host',gen_random_uuid()::text,true);
select set_config('test.guest',gen_random_uuid()::text,true);
select set_config('test.outsider',gen_random_uuid()::text,true);
select set_config('test.activity',gen_random_uuid()::text,true);
select set_config('test.story',gen_random_uuid()::text,true);
insert into auth.users(id,email) select current_setting('test.'||x)::uuid, 'release-'||current_setting('test.'||x)||'@example.com'
from unnest(array['host','guest','outsider']) x;
insert into public.profiles(id,display_name,home_city) select current_setting('test.'||x)::uuid,x,'Oslo'
from unnest(array['host','guest','outsider']) x;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.host'),true);
insert into public.activities(id,creator_id,title,category,city,activity_date,start_time,end_time,max_people)
values(current_setting('test.activity')::uuid,auth.uid(),'Rollback-only release check','Sport','Oslo',current_date,'12:00','13:00',2);
insert into public.participants(activity_id,user_id) values(current_setting('test.activity')::uuid,auth.uid());
select set_config('request.jwt.claim.sub',current_setting('test.guest'),true);
insert into public.participants(activity_id,user_id) values(current_setting('test.activity')::uuid,auth.uid());
do $$ declare rejected boolean:=false; begin
  begin update public.participants set status='checked_in' where user_id=auth.uid(); exception when others then rejected:=true; end;
  if not rejected then raise exception 'FAIL: direct client forged check-in'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.outsider'),true);
do $$ declare rejected boolean:=false; begin
  begin insert into public.participants(activity_id,user_id) values(current_setting('test.activity')::uuid,auth.uid()); exception when others then rejected:=true; end;
  if not rejected then raise exception 'FAIL: capacity not enforced'; end if;
  rejected:=false;
  begin perform public.confirm_meetup(current_setting('test.activity')::uuid,59.91,10.75,10,now()); exception when others then rejected:=true; end;
  if not rejected then raise exception 'FAIL: nonparticipant confirmed'; end if;
  if has_table_privilege('authenticated','private.meetup_locations','SELECT') then raise exception 'FAIL: locations readable'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.host'),true);
do $$ declare rejected boolean:=false; r jsonb; begin
  begin perform public.confirm_meetup(current_setting('test.activity')::uuid,59.91,10.75,10,now()-interval '3 minutes'); exception when others then rejected:=true; end;
  if not rejected then raise exception 'FAIL: stale position accepted'; end if;
  rejected:=false;
  begin perform public.confirm_meetup(current_setting('test.activity')::uuid,59.91,10.75,500,now()); exception when others then rejected:=true; end;
  if not rejected then raise exception 'FAIL: inaccurate position accepted'; end if;
  r:=public.confirm_meetup(current_setting('test.activity')::uuid,59.91,10.75,10,now());
  if (r->>'confirmed')::boolean then raise exception 'FAIL: first tap completed handshake'; end if;
end $$;
select set_config('app.meetup_write','',true);
select set_config('request.jwt.claim.sub',current_setting('test.guest'),true);
do $$ declare r jsonb; begin
  r:=public.confirm_meetup(current_setting('test.activity')::uuid,60.91,10.75,10,now());
  if (r->>'confirmed')::boolean then raise exception 'FAIL: distant locations matched'; end if;
  r:=public.confirm_meetup(current_setting('test.activity')::uuid,59.9101,10.7501,10,now());
  if not (r->>'confirmed')::boolean then raise exception 'FAIL: nearby mutual check-in failed'; end if;
  if (select status from public.activities where id=current_setting('test.activity')::uuid)<>'active' then raise exception 'FAIL: meetup not active'; end if;
end $$;
select set_config('app.meetup_write','',true);
select public.complete_activity(current_setting('test.activity')::uuid);
select public.complete_activity(current_setting('test.activity')::uuid);
do $$ begin
 if (select completed_count from public.profiles where id=auth.uid())<>1 then raise exception 'FAIL: completion count not idempotent'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.host'),true);
insert into public.public_moments(id,activity_id,author_id,reflection,approved_by)
values(current_setting('test.story')::uuid,current_setting('test.activity')::uuid,auth.uid(),
 'Ken and I went to the gym, had dinner afterwards, and plan to go next week. Wanna join?!',
 array[auth.uid(),current_setting('test.guest')::uuid]);
do $$ begin
 if (select is_published from public.public_moments where id=current_setting('test.story')::uuid) then raise exception 'FAIL: author forged partner consent'; end if;
 if (select cardinality(approved_by) from public.public_moments where id=current_setting('test.story')::uuid)<>1 then raise exception 'FAIL: consent not reset'; end if;
end $$;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 if exists(select 1 from public.public_moments where id=current_setting('test.story')::uuid) then raise exception 'FAIL: draft publicly visible'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.outsider'),true);
do $$ declare rejected boolean:=false; begin
 begin perform public.approve_public_moment(current_setting('test.story')::uuid,(select content_revision from public.public_moments where id=current_setting('test.story')::uuid)); exception when others then rejected:=true; end;
 if not rejected then raise exception 'FAIL: outsider approved story'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.guest'),true);
select public.approve_public_moment(current_setting('test.story')::uuid,(select content_revision from public.public_moments where id=current_setting('test.story')::uuid));
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 if not exists(select 1 from public.public_moments where id=current_setting('test.story')::uuid and is_published and location_confirmed and photo_url is null) then
 raise exception 'FAIL: jointly approved text story not published'; end if;
end $$;
reset role;
do $$ begin
 if exists(select 1 from private.meetup_locations where activity_id=current_setting('test.activity')::uuid) then raise exception 'FAIL: coordinates not cleared on completion'; end if;
end $$;
insert into private.meetup_locations(activity_id,user_id,lat,lng,accuracy,received_at)
values(current_setting('test.activity')::uuid,current_setting('test.host')::uuid,59.91,10.75,10,now()-interval '16 minutes');
select private.expire_meetup_locations();
do $$ begin
 if exists(select 1 from private.meetup_locations where activity_id=current_setting('test.activity')::uuid) then raise exception 'FAIL: expired coordinates retained'; end if;
 if exists(select 1 from pg_policies where schemaname='storage' and policyname in ('safety_vault_insert_only','public_moments_storage_insert')) then raise exception 'FAIL: photo uploads still permitted'; end if;
end $$;
-- A phone call also needs two taps, but no location; blocked pairs cannot confirm.
select set_config('test.phone',gen_random_uuid()::text,true);
set local role authenticated;
select set_config('app.meetup_write','',true);
select set_config('request.jwt.claim.sub',current_setting('test.host'),true);
insert into public.activities(id,creator_id,title,category,city,is_phone_call,activity_date,start_time,end_time,max_people)
values(current_setting('test.phone')::uuid,auth.uid(),'Rollback-only phone check','Phone Call','Any city',true,current_date,'14:00','15:00',2);
insert into public.participants(activity_id,user_id) values(current_setting('test.phone')::uuid,auth.uid());
do $$ declare r jsonb; begin
 r:=public.confirm_meetup(current_setting('test.phone')::uuid);
 if (r->>'confirmed')::boolean then raise exception 'FAIL: phone call activated on one tap'; end if;
end $$;
select set_config('app.meetup_write','',true);
select set_config('request.jwt.claim.sub',current_setting('test.guest'),true);
insert into public.participants(activity_id,user_id) values(current_setting('test.phone')::uuid,auth.uid());
select set_config('request.jwt.claim.sub',current_setting('test.host'),true);
insert into public.blocked_users(blocker_id,blocked_id) values(auth.uid(),current_setting('test.guest')::uuid);
select set_config('request.jwt.claim.sub',current_setting('test.guest'),true);
do $$ declare rejected boolean:=false; begin
 begin perform public.confirm_meetup(current_setting('test.phone')::uuid); exception when others then rejected:=true; end;
 if not rejected then raise exception 'FAIL: blocked pair confirmed'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.host'),true);
delete from public.blocked_users where blocker_id=auth.uid() and blocked_id=current_setting('test.guest')::uuid;
select set_config('request.jwt.claim.sub',current_setting('test.guest'),true);
do $$ declare r jsonb; begin
 r:=public.confirm_meetup(current_setting('test.phone')::uuid);
 if not (r->>'confirmed')::boolean then raise exception 'FAIL: mutual phone call failed'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.outsider'),true);
do $$ declare rejected boolean:=false; begin
 begin perform public.end_meetup(current_setting('test.phone')::uuid); exception when others then rejected:=true; end;
 if not rejected then raise exception 'FAIL: outsider ended meetup'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.guest'),true);
select public.end_meetup(current_setting('test.phone')::uuid);
select public.end_meetup(current_setting('test.phone')::uuid);
do $$ begin
 if (select status from public.activities where id=current_setting('test.phone')::uuid)<>'ended_early' then raise exception 'FAIL: end meetup failed'; end if;
 if (select status from public.participants where activity_id=current_setting('test.phone')::uuid and user_id=auth.uid())<>'walked_away' then raise exception 'FAIL: participant not ended'; end if;
end $$;
-- Public content is checked on the server, while innocent substrings are allowed.
do $$ declare rejected boolean:=false; begin
 begin update public.profiles set display_name='Kill yourself' where id=auth.uid(); exception when others then rejected:=true; end;
 if not rejected then raise exception 'FAIL: prohibited public content accepted'; end if;
 update public.profiles set display_name='Scunthorpe Runner' where id=auth.uid();
end $$;
reset role;
rollback;
