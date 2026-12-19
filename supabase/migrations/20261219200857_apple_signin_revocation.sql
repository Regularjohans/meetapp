-- Only Edge Functions using the service role can read or write revocation tokens.
create table public.apple_signin_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null,
  client_id text not null,
  updated_at timestamptz not null default now()
);
alter table public.apple_signin_tokens enable row level security;
revoke all on public.apple_signin_tokens from public, anon, authenticated;
grant select, insert, update, delete on public.apple_signin_tokens to service_role;
