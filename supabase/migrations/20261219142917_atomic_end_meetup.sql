-- End the activity and clear private coordinates in one transaction.
create or replace function private.end_meetup_body(p_activity_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare s text; uid uuid:=auth.uid();
begin
  select status into s from public.activities where id=p_activity_id for update;
  if not found or uid is null or not exists(select 1 from public.participants
    where activity_id=p_activity_id and user_id=uid and status in ('joined','checked_in','walked_away')) then
    raise exception 'Join this meetup first';
  end if;
  if s='ended_early' then return; end if;
  if s='completed' then raise exception 'This meetup is already completed'; end if;
  update public.activities set status='ended_early',completed_at=now() where id=p_activity_id;
  update public.participants set status='walked_away' where activity_id=p_activity_id and user_id=uid;
end $$;
revoke all on function private.end_meetup_body(uuid) from public,anon;
grant execute on function private.end_meetup_body(uuid) to authenticated;
create or replace function public.end_meetup(p_activity_id uuid)
returns void language sql security invoker set search_path='' as $$ select private.end_meetup_body(p_activity_id); $$;
revoke all on function public.end_meetup(uuid) from public,anon;
grant execute on function public.end_meetup(uuid) to authenticated;
-- Account deletion must go through the Edge Function that also removes Auth.
revoke execute on function public.delete_my_profile_data() from public,anon,authenticated;
