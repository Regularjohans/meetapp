import { createRemoteJWKSet, jwtVerify } from 'https://esm.sh/jose@6.1.3';

const appleKeys = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));

export async function validateAppleRefreshToken(token, user) {
  const identity = user.identities?.find((item) => item.provider === 'apple');
  if (!identity || typeof token !== 'string' || !token || token.length > 8192) {
    throw new Error('Invalid Apple sign-in');
  }
  const clientId = Deno.env.get('APPLE_CLIENT_ID');
  const secret = Deno.env.get('APPLE_CLIENT_SECRET');
  if (!clientId || !secret) throw new Error('Apple sign-in is not configured');
  const response = await fetch('https://appleid.apple.com/auth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: secret,
      grant_type: 'refresh_token', refresh_token: token }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Could not validate Apple sign-in');
  const data = await response.json();
  const { payload } = await jwtVerify(data.id_token, appleKeys, {
    issuer: ['https://appleid.apple.com', 'https://account.apple.com'],
    audience: clientId,
    algorithms: ['RS256'],
  });
  if (payload.sub !== identity.identity_data?.sub) throw new Error('Apple account does not match');
  return { refresh_token: token, client_id: clientId };
}

export async function revokeAppleSignIn(admin, user) {
  if (!user.identities?.some((item) => item.provider === 'apple')) return;
  const { data, error } = await admin.from('apple_signin_tokens')
    .select('refresh_token, client_id').eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  // A missing token must not prevent account deletion. The caller then shows
  // Apple's documented manual revocation instructions after deleting the data.
  if (!data) return { manualRevocation: true };
  const secret = Deno.env.get('APPLE_CLIENT_SECRET');
  if (!secret) throw new Error('Apple sign-in is not configured');
  const response = await fetch('https://appleid.apple.com/auth/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: data.client_id, client_secret: secret,
      token: data.refresh_token, token_type_hint: 'refresh_token' }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Could not revoke Apple sign-in. Please try again.');
  return { manualRevocation: false };
}
