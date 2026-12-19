import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';
import { validateAppleRefreshToken } from '../_shared/apple-auth.js';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers });
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const anon = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !anon || !serviceKey) throw new Error('Missing configuration');
    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: req.headers.get('Authorization') || '' } },
    });
    const { data, error } = await userClient.auth.getUser();
    if (error || !data?.user) return new Response('{"error":"Unauthorized"}', { status: 401, headers });
    const { refresh_token } = await req.json();
    const verified = await validateAppleRefreshToken(refresh_token, data.user);
    const admin = createClient(url, serviceKey);
    const { error: saveError } = await admin.from('apple_signin_tokens')
      .upsert({ user_id: data.user.id, ...verified, updated_at: new Date().toISOString() });
    if (saveError) throw saveError;
    return new Response('{"saved":true}', { headers });
  } catch {
    // Never expose provider tokens or provider responses in errors or logs.
    return new Response('{"error":"Could not finish Apple sign-in. Please try again."}', { status: 400, headers });
  }
});
