begin;
alter table public.activity_notifications disable trigger dispatch_activity_push;
-- Entire fixture rolls back. Fake device tokens never reach a provider.
insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
select ('98762000-0000-4000-8000-00000000000'||n)::uuid,'authenticated','authenticated','push-check-'||n||'@example.invalid','{"provider":"google","providers":["google"]}'::jsonb,'{}'::jsonb from generate_series(1,8)n;
insert into public.profiles(id,display_name,home_city)
select ('98762000-0000-4000-8000-00000000000'||n)::uuid,'Push test '||n,'Oslo' from generate_series(1,8)n;
insert into public.activities(id,creator_id,title,category,city,meeting_spot,activity_date,start_time,end_time,max_people)
values('98762000-0000-4000-8000-000000000010','98762000-0000-4000-8000-000000000001','Push integration fixture','Walk','Oslo','Test spot',current_date+1,'12:00','13:00',12);
insert into public.participants(activity_id,user_id,role,status)
select '98762000-0000-4000-8000-000000000010',('98762000-0000-4000-8000-00000000000'||n)::uuid,'guest','joined' from unnest(array[1,3,4,5,6,8])n;
set local role authenticated;
do $$declare n integer;begin
 foreach n in array array[1,3,4,5,6,8] loop
  perform set_config('request.jwt.claims',jsonb_build_object('sub','98762000-0000-4000-8000-00000000000'||n,'role','authenticated')::text,true);
  perform public.register_push_device('android',repeat(n::text,64));
 end loop;
 begin perform 1 from private.activity_push_devices;raise exception 'Private device table exposed';exception when insufficient_privilege then null;end;
 begin perform public.claim_activity_push(array['android'],50);raise exception 'Client can claim queue';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"98762000-0000-4000-8000-000000000002","role":"authenticated"}',true);
insert into public.activity_comments(id,activity_id,author_id,body) values('98762000-0000-4000-8000-000000000011','98762000-0000-4000-8000-000000000010','98762000-0000-4000-8000-000000000002','Meet by the entrance.');
reset role;
do $$begin
 if (select count(*) from private.activity_push_outbox q join public.activity_notifications n on n.id=q.notification_id where n.activity_id='98762000-0000-4000-8000-000000000010' and n.kind='comment')<>6 then raise exception 'Device fanout mismatch';end if;
end $$;
-- A phone changes accounts while the old user's notification is pending.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"98762000-0000-4000-8000-000000000007","role":"authenticated"}',true);
select public.register_push_device('android',repeat('1',64));
reset role;
do $$begin
 if exists(select 1 from private.activity_push_outbox where recipient_id='98762000-0000-4000-8000-000000000001') then raise exception 'Account rebinding retained stale delivery';end if;
end $$;
-- Conditions can change between enqueue and delivery.
update public.activity_notifications set read_at=now() where user_id='98762000-0000-4000-8000-000000000003';
insert into public.activity_comment_preferences(activity_id,user_id,muted) values('98762000-0000-4000-8000-000000000010','98762000-0000-4000-8000-000000000004',true);
insert into public.blocked_users(blocker_id,blocked_id) values('98762000-0000-4000-8000-000000000005','98762000-0000-4000-8000-000000000002');
update public.participants set status='left' where activity_id='98762000-0000-4000-8000-000000000010' and user_id='98762000-0000-4000-8000-000000000006';
create temp table push_test_claim(data jsonb);
grant all on push_test_claim to service_role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
insert into push_test_claim select coalesce(jsonb_agg(x),'[]'::jsonb) from jsonb_array_elements(public.claim_activity_push(array['android'],50))x
where x->>'activity_id'='98762000-0000-4000-8000-000000000010' and x->>'kind'='comment';
do $$declare claim jsonb;begin
 select data into claim from push_test_claim;
 if jsonb_array_length(claim)<>1 then raise exception 'Claim failed read/mute/block/leave filtering';end if;
 if claim->0->>'token'<>repeat('8',64) then raise exception 'Claim returned wrong recipient';end if;
 if exists(select 1 from jsonb_array_elements(public.claim_activity_push(array['android'],50))x where x->>'activity_id'='98762000-0000-4000-8000-000000000010' and x->>'kind'='comment') then raise exception 'Same delivery claimed twice';end if;
 perform public.finish_activity_push((claim->0->>'delivery_id')::uuid,gen_random_uuid(),'sent');
end $$;
reset role;
do $$begin
 if (select state from private.activity_push_outbox where recipient_id='98762000-0000-4000-8000-000000000008')<>'sending' then raise exception 'Wrong lease changed delivery';end if;
end $$;
set local role service_role;
do $$declare claim jsonb;begin
 select data into claim from push_test_claim;
 perform public.finish_activity_push((claim->0->>'delivery_id')::uuid,(claim->0->>'lease_id')::uuid,'retry','TEST_TEMPORARY');
end $$;
reset role;
update private.activity_push_outbox set available_at=now() where recipient_id='98762000-0000-4000-8000-000000000008';
truncate push_test_claim;
set local role service_role;
insert into push_test_claim select coalesce(jsonb_agg(x),'[]'::jsonb) from jsonb_array_elements(public.claim_activity_push(array['android'],50))x
where x->>'activity_id'='98762000-0000-4000-8000-000000000010' and x->>'kind'='comment';
do $$declare claim jsonb;begin
 select data into claim from push_test_claim;
 if jsonb_array_length(claim)<>1 then raise exception 'Retry was not available';end if;
 perform public.finish_activity_push((claim->0->>'delivery_id')::uuid,(claim->0->>'lease_id')::uuid,'sent');
end $$;
reset role;
do $$begin
 if not exists(select 1 from private.activity_push_outbox where recipient_id='98762000-0000-4000-8000-000000000008' and state='sent' and attempts=2) then raise exception 'Retry outcome failed';end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"98762000-0000-4000-8000-000000000007","role":"authenticated"}',true);
select public.unregister_push_device('android',repeat('1',64));
reset role;
do $$begin
 if exists(select 1 from private.activity_push_devices where user_id='98762000-0000-4000-8000-000000000007') then raise exception 'Device unregistration failed';end if;
end $$;
rollback;
select 'PASS: device privacy, per-recipient outbox, safe account rebinding, read/mute/block/leave suppression, exclusive leases and retry completion; fixture rolled back.' as result;
