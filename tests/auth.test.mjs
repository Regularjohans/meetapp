import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { LiveStore } from '../public/js/live-store.js';
import { authRedirectUrl, isAuthCallback, registerNativeAuth } from '../public/js/auth.js';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; delete globalThis.window; });

function platform(name) {
  globalThis.window = {
    location: { origin: 'https://example.com', pathname: '/wannajoin/' },
    Capacitor: { isNativePlatform: () => name !== 'web', getPlatform: () => name, Plugins: {} },
  };
}

for (const [name, expected] of [
  ['android', 'app.meetapp.mobile://auth-callback'],
  ['ios', 'app.wannajoin.mobile://auth-callback'],
  ['web', 'https://example.com/wannajoin/'],
]) {
  test(`${name}: callback uses this platform's registered address`, () => {
    platform(name);
    assert.equal(authRedirectUrl(), expected);
    assert.equal(isAuthCallback(expected + '?code=test-code'), true);
    assert.equal(isAuthCallback('https://unrelated.example/auth-callback?code=test'), false);
    assert.equal(isAuthCallback(expected + '/other?code=test'), false);
  });
}

test('native callback handles cold launch and duplicate warm event once', async () => {
  platform('android');
  let listener, exchanges = 0, closes = 0;
  const url = authRedirectUrl() + '?code=test';
  window.Capacitor.Plugins.App = {
    addListener: async (name, callback) => { assert.equal(name, 'appUrlOpen'); listener = callback; },
    getLaunchUrl: async () => ({ url }),
  };
  window.Capacitor.Plugins.Browser = { close: async () => { closes++; } };
  await registerNativeAuth({ handleAuthCallbackUrl: async () => { exchanges++; } }, assert.fail);
  await listener({ url });
  await listener({ url: 'https://unrelated.example/?code=other' });
  assert.equal(exchanges, 1);
  assert.equal(closes, 1);
});

test('native callback errors reach the UI and close the sign-in browser', async () => {
  platform('ios');
  const messages = [];
  let closed = false;
  window.Capacitor.Plugins.App = {
    addListener: async () => {}, getLaunchUrl: async () => ({ url: authRedirectUrl() + '?code=expired' }),
  };
  window.Capacitor.Plugins.Browser = { close: async () => { closed = true; } };
  await registerNativeAuth({ handleAuthCallbackUrl: async () => { throw new Error('Expired'); } }, (m) => messages.push(m));
  assert.deepEqual(messages, ['Expired']);
  assert.equal(closed, true);
});

for (const name of ['web', 'android', 'ios']) for (const provider of ['google', 'apple']) {
  test(`${name}/${provider}: OAuth uses browser redirect or native browser appropriately`, async () => {
    platform(name);
    let options, opened;
    window.Capacitor.Plugins.Browser = { open: async (args) => { opened = args.url; } };
    const store = new LiveStore();
    store.supabase = { auth: { signInWithOAuth: async (args) => {
      options = args; return { data: { url: 'https://provider.example/authorize' }, error: null };
    } } };
    await store.signInWithOAuth(provider);
    assert.equal(options.provider, provider);
    assert.equal(options.options.redirectTo, authRedirectUrl());
    assert.equal(options.options.skipBrowserRedirect, name !== 'web');
    assert.equal(opened, name === 'web' ? undefined : 'https://provider.example/authorize');
  });
}

test('missing native browser cannot navigate the app WebView into OAuth', async () => {
  platform('android');
  const store = new LiveStore();
  store.supabase = { auth: { signInWithOAuth: assert.fail } };
  await assert.rejects(store.signInWithOAuth('apple'), /update the app/);
});

test('callback code exchange errors are not silently swallowed', async () => {
  platform('android');
  const store = new LiveStore();
  store.supabase = { auth: { exchangeCodeForSession: async () => ({ error: new Error('Expired code') }) } };
  await assert.rejects(store.handleAuthCallbackUrl(authRedirectUrl() + '?code=expired'), /Expired code/);
  await assert.rejects(store.handleAuthCallbackUrl(authRedirectUrl() + '?error=access_denied'), /cancelled/);
  assert.equal(await store.handleAuthCallbackUrl('https://unrelated.example/?code=test'), null);
});

test('failed sign-out does not falsely clear the local signed-in state', async () => {
  const store = new LiveStore();
  store.user = { id: 'still-signed-in' };
  store.supabase = { auth: { signOut: async () => ({ error: new Error('Network failed') }) } };
  await assert.rejects(store.signOut(), /Network failed/);
  assert.equal(store.user.id, 'still-signed-in');
});

for (const response of [{ error: new Error('Unavailable') }, { data: {} }]) {
  test('failed account deletion never falls back to profile-only deletion', async () => {
    const store = new LiveStore();
    store.user = { id: 'keep-account' };
    store.supabase = { functions: { invoke: async () => response }, rpc: assert.fail, auth: { getSession: async () => ({ data: {} }), signOut: assert.fail } };
    await assert.rejects(store.deleteAccount(), /could not be completed/);
    assert.equal(store.user.id, 'keep-account');
  });
}

test('confirmed account deletion signs out', async () => {
  const store = new LiveStore();
  store.user = { id: 'removed-account' };
  store.supabase = {
    functions: { invoke: async () => ({ data: { deleted: true } }) },
    auth: { getSession: async () => ({ data: {} }), signOut: async () => ({ error: null }) },
  };
  assert.equal(await store.deleteAccount(), true);
  assert.equal(store.user, null);
});

 test('only Google and Apple can start authentication', async () => {
  platform('web');
  const store = new LiveStore();
  store.supabase = { auth: { signInWithOAuth: assert.fail } };
  for (const provider of ['email', 'phone', 'github', '', null]) {
    await assert.rejects(store.signInWithOAuth(provider), /Unsupported/);
  }
  for (const method of ['signInWithPassword', 'signUpWithPassword', 'sendMagicLink', 'verifyEmailOtp']) {
    assert.equal(typeof store[method], 'undefined');
  }
});

test('callback links containing raw tokens cannot sign in', async () => {
  platform('ios');
  const store = new LiveStore();
  store.supabase = { auth: { setSession: assert.fail, exchangeCodeForSession: assert.fail } };
  assert.equal(await store.handleAuthCallbackUrl(authRedirectUrl() + '#access_token=untrusted&refresh_token=untrusted'), null);
  assert.equal(store.user, null);
});

test('only Apple provider refresh tokens are sent for revocation storage', async () => {
  const store = new LiveStore();
  const calls = [];
  store.supabase = { functions: { invoke: async (...args) => { calls.push(args); return { data: { saved: true } }; } } };
  await store.saveAppleSignIn({ user: { app_metadata: { provider: 'google' } }, provider_refresh_token: 'google-token' });
  await store.saveAppleSignIn({ user: { app_metadata: { provider: 'apple' } } });
  assert.equal(calls.length, 0);
  await store.saveAppleSignIn({ user: { app_metadata: { provider: 'apple' } }, provider_refresh_token: 'apple-token' });
  assert.deepEqual(calls, [['save-apple-signin', { body: { refresh_token: 'apple-token' } }]]);
});

test('deleted account stays deleted if the local sign-out network request fails', async () => {
  const store = new LiveStore();
  store.user = { id: 'deleted' };
  store.supabase = {
    functions: { invoke: async () => ({ data: { deleted: true, appleManualRevocation: true } }) },
    auth: { getSession: async () => ({ data: {} }), signOut: async () => { throw new Error('Offline'); } },
  };
  assert.deepEqual(await store.deleteAccount(), { appleManualRevocation: true });
  assert.equal(store.user, null);
});

test('linked accounts use the provider selected for this sign-in', async () => {
  const store = new LiveStore();
  const calls = [];
  store.supabase = { functions: { invoke: async (...args) => { calls.push(args); return { data: { saved: true } }; } } };
  store.oauthProvider = 'apple';
  await store.saveAppleSignIn({ user: { app_metadata: { provider: 'google' } }, provider_refresh_token: 'apple-token' });
  assert.equal(calls.length, 1);
  store.oauthProvider = 'google';
  await store.saveAppleSignIn({ user: { app_metadata: { provider: 'apple' } }, provider_refresh_token: 'google-token' });
  assert.equal(calls.length, 1);
});


test('deletion forwards only an existing Google token for the same session user', async () => {
  for (const [provider, sessionId, expected] of [['google','account',true],['apple','account',false],['google','other',false]]) {
    const store = new LiveStore();
    store.user = { id: 'account' }; store.oauthProvider = provider;
    let payload;
    store.supabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: sessionId }, provider_token: 'existing-token' } } }), signOut: async () => ({}) },
      functions: { invoke: async (name, options) => { assert.equal(name, 'delete-account'); payload=options.body; return {data:{deleted:true}}; } },
    };
    await store.deleteAccount();
    assert.deepEqual(payload,expected ? {google_access_token:'existing-token'} : {});
  }
});

test('Google deletion fallback is surfaced after actual account deletion', async () => {
  const store = new LiveStore(); store.user={id:'deleted'};
  store.supabase={auth:{getSession:async()=>({data:{}}),signOut:async()=>({})},functions:{invoke:async()=>({data:{deleted:true,googleManualRevocation:true}})}};
  assert.deepEqual(await store.deleteAccount(),{googleManualRevocation:true});
  assert.equal(store.user,null);
});
