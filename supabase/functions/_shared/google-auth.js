// Public OAuth client identifier, not a client secret. No Google credentials are persisted here.
const GOOGLE_CLIENT_ID = '1043045235060-ufa9iu91vjel8e5or1722jfvjecbnq92.apps.googleusercontent.com';

export async function revokeGoogleSignIn(token, user) {
  const identity = user.identities?.find((item) => item.provider === 'google');
  if (!identity) return;
  if (typeof token !== 'string' || !token || token.length > 8192) return { manualRevocation: true };

  let infoResponse;
  try {
    // Same POST/header transport used by Google's OAuth2Client.getTokenInfo.
    // Keep the token out of URLs and never trust client-supplied identity claims.
    infoResponse = await fetch('https://oauth2.googleapis.com/tokeninfo', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      signal: AbortSignal.timeout(15000),
    });
  } catch { throw new Error('Could not verify Google sign-in. Please try again.'); }
  if ([400, 401].includes(infoResponse.status)) return { manualRevocation: true };
  if (!infoResponse.ok) throw new Error('Could not verify Google sign-in. Please try again.');
  let info;
  try { info = await infoResponse.json(); }
  catch { throw new Error('Could not verify Google sign-in. Please try again.'); }
  if (!identity.identity_data?.sub || info.sub !== identity.identity_data.sub || info.aud !== GOOGLE_CLIENT_ID) {
    throw new Error('Google sign-in does not match this account. Sign in with Google again before deleting.');
  }
  if (Number(info.expires_in) <= 0) return { manualRevocation: true };

  let response;
  try {
    response = await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(15000),
    });
  } catch { throw new Error('Could not disconnect Google sign-in. Please try again.'); }
  // The token may expire or be revoked between verification and revocation.
  if (response.status === 400) return { manualRevocation: true };
  if (!response.ok) throw new Error('Could not disconnect Google sign-in. Please try again.');
  return { manualRevocation: false };
}
