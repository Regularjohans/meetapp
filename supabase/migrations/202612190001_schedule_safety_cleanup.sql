-- Keep scheduler credentials in Vault. The custom secret authorizes only cleanup;
-- the public anon JWT satisfies the Edge gateway but cannot authorize deletion.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'wannajoin_cleanup_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'),
      'wannajoin_cleanup_secret', 'Authorizes only the scheduled safety-vault cleanup');
  end if;
end;
$$;

create or replace function public.verify_safety_cleanup_secret(candidate text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select coalesce(length(candidate) = 64 and exists (
    select 1 from vault.decrypted_secrets
    where name = 'wannajoin_cleanup_secret' and decrypted_secret = candidate
  ), false);
$$;

revoke all on function public.verify_safety_cleanup_secret(text) from public, anon, authenticated;
grant execute on function public.verify_safety_cleanup_secret(text) to service_role;

create or replace function private.invoke_safety_cleanup()
returns bigint
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'wannajoin_project_url')
      || '/functions/v1/cleanup-safety-vault',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'wannajoin_anon_jwt'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'wannajoin_cleanup_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
$$;

revoke all on function private.invoke_safety_cleanup() from public, anon, authenticated;

-- Idempotently maintain one job. Provision project URL and public anon JWT in
-- Vault before applying this migration (neither is a privileged credential).
select cron.schedule('wannajoin-safety-vault-cleanup', '*/15 * * * *',
  'select private.invoke_safety_cleanup();');

-- These RPCs authenticate internally; anonymous callers have no use for them.
revoke execute on function public.complete_activity(uuid) from public, anon;
revoke execute on function public.delete_my_profile_data() from public, anon;
do $$ begin
 if to_regprocedure('public.rls_auto_enable()') is not null then
   execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
 end if;
end $$;
grant execute on function public.complete_activity(uuid) to authenticated;
grant execute on function public.delete_my_profile_data() to authenticated;
