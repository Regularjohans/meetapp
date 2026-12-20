import { createClient } from 'npm:@supabase/supabase-js@2.120.1';
import { JWT } from 'npm:google-auth-library@11.4.1';
import { importPKCS8, SignJWT } from 'npm:jose@6.3.1';
import { createPushSender, deliverClaimedPush } from './delivery.js';

let apnsCache = { token: '', expires: 0 };
let googleClient: JWT | null = null;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async req => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'Delivery not configured' }, 503);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    let authorized = req.headers.get('Authorization') === `Bearer ${serviceKey}`;
    const candidate = req.headers.get('x-push-secret');
    if (!authorized && candidate && candidate.length >= 32 && candidate.length <= 512) {
      const { data, error } = await admin.rpc('verify_activity_push_secret', { p_secret: candidate });
      authorized = !error && data === true;
    }
    if (!authorized) return json({ error: 'Unauthorized' }, 401);

    const googleCredentials = Deno.env.get('FCM_SERVICE_ACCOUNT_JSON');
    const apnsKey = Deno.env.get('APNS_PRIVATE_KEY');
    const apnsKeyId = Deno.env.get('APNS_KEY_ID');
    const apnsTeam = Deno.env.get('APNS_TEAM_ID');
    const apnsTopic = Deno.env.get('APNS_TOPIC') || 'app.wannajoin.mobile';
    let fcmProject = '';
    const platforms = [];
    if (googleCredentials) {
      const credentials = JSON.parse(googleCredentials);
      if (credentials.project_id && credentials.client_email && credentials.private_key) {
        fcmProject = credentials.project_id;
        googleClient ||= new JWT({ email: credentials.client_email, key: credentials.private_key, scopes: ['https://www.googleapis.com/auth/firebase.messaging'] });
        platforms.push('android');
      }
    }
    if (apnsKey && apnsKeyId && apnsTeam) platforms.push('ios');
    if (!platforms.length) return json({ error: 'Push providers not configured' }, 503);
    const send = createPushSender({
      fcmProject, apnsTopic, apnsEnvironment: Deno.env.get('APNS_ENVIRONMENT') || 'production',
      getFcmAccessToken: async () => {
        const { token } = await googleClient!.getAccessToken();
        if (!token) throw new Error('FCM credentials unavailable');
        return token;
      },
      getApnsAccessToken: async () => {
        if (apnsCache.expires <= Date.now()) {
          const key = await importPKCS8(apnsKey!.replace(/\\n/g, '\n'), 'ES256');
          apnsCache = {
            token: await new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: apnsKeyId }).setIssuer(apnsTeam!).setIssuedAt().sign(key),
            expires: Date.now() + 45 * 60 * 1000,
          };
        }
        return apnsCache.token;
      },
    });
    return json(await deliverClaimedPush(admin, send, platforms));
  } catch {
    return json({ error: 'Push delivery temporarily unavailable' }, 503);
  }
});
