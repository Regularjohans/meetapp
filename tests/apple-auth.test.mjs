import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = (await readFile(new URL('../supabase/functions/_shared/apple-auth.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '').replace(/export /g, '');
const user = { id: 'user-a', identities: [{ provider: 'apple', identity_data: { sub: 'apple-a' } }] };
function fixture({ subject = 'apple-a', ok = true, saved = true, verifyError = null } = {}) {
  const requests = [];
  const scope = {
    URL, URLSearchParams, AbortSignal,
    Deno: { env: { get: (key) => ({ APPLE_CLIENT_ID: 'app.wannajoin.signin', APPLE_CLIENT_SECRET: 'test-secret' })[key] } },
    createRemoteJWKSet: () => 'verified-keys',
    jwtVerify: async (token, keys, options) => {
      if (verifyError) throw verifyError;
      assert.equal(token, 'test-id-token');
      assert.equal(keys, 'verified-keys');
      assert.equal(options.audience, 'app.wannajoin.signin');
      assert.equal(options.algorithms[0], 'RS256');
      return { payload: { sub: subject } };
    },
    fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok, json: async () => ({ id_token: 'test-id-token' }) };
    },
  };
  vm.createContext(scope);
  vm.runInContext(source, scope);
  const admin = { from: (table) => {
    assert.equal(table, 'apple_signin_tokens');
    return { select: () => ({ eq: (key, id) => {
      assert.equal(key, 'user_id'); assert.equal(id, user.id);
      return { maybeSingle: async () => ({ data: saved ? { refresh_token: 'stored-token', client_id: 'app.wannajoin.signin' } : null }) };
    } }) };
  } };
  return { ...scope, requests, admin };
}

test('Apple token storage validates the provider identity and audience', async () => {
  const f = fixture();
  const verified = await f.validateAppleRefreshToken('test-refresh', user);
  assert.equal(verified.refresh_token, 'test-refresh');
  assert.equal(f.requests[0].options.body.get('grant_type'), 'refresh_token');
});

test('Apple token for another account cannot overwrite the caller’s token', async () => {
  const f = fixture({ subject: 'apple-b' });
  await assert.rejects(f.validateAppleRefreshToken('test-refresh', user), /does not match/);
});

test('invalid Apple signatures are rejected', async () => {
  const f = fixture({ verifyError: new Error('Invalid signature') });
  await assert.rejects(f.validateAppleRefreshToken('test-refresh', user), /Invalid signature/);
});

test('non-Apple users and malformed tokens never contact Apple', async () => {
  const f = fixture();
  await assert.rejects(f.validateAppleRefreshToken('test-refresh', { id: 'user-a', identities: [] }));
  for (const token of ['', null, 'x'.repeat(8193)]) await assert.rejects(f.validateAppleRefreshToken(token, user));
  assert.equal(f.requests.length, 0);
});

test('deletion revokes only the current user’s server-stored Apple token', async () => {
  const f = fixture();
  const result = await f.revokeAppleSignIn(f.admin, user);
  assert.equal(result.manualRevocation, false);
  assert.equal(f.requests[0].url, 'https://appleid.apple.com/auth/revoke');
  assert.equal(f.requests[0].options.body.get('token'), 'stored-token');
});

test('Apple outage is surfaced instead of falsely claiming revocation', async () => {
  const f = fixture({ ok: false });
  await assert.rejects(f.revokeAppleSignIn(f.admin, user), /Could not revoke/);
});

test('missing Apple token allows deletion with explicit manual revocation instructions', async () => {
  const f = fixture({ saved: false });
  assert.equal((await f.revokeAppleSignIn(f.admin, user)).manualRevocation, true);
  assert.equal(f.requests.length, 0);
});

test('Google-only deletion does not contact Apple', async () => {
  const f = fixture();
  assert.equal(await f.revokeAppleSignIn({}, { identities: [{ provider: 'google' }] }), undefined);
  assert.equal(f.requests.length, 0);
});
