-- Authors can remove their own posts. Existing foreign keys cascade post
-- notifications and their queued deliveries; the activity itself is retained.
revoke delete on public.public_moments from public, anon;
grant delete on public.public_moments to authenticated;
create policy public_moments_delete_author on public.public_moments
  for delete to authenticated
  using ((select auth.uid()) = author_id);
