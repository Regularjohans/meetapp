// Actual app/LiveStore with a local Supabase boundary fixture; no real accounts or backend calls.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:3010';
const postId = '98767000-0000-4000-8000-000000000003';
const screenshotDir = process.env.SCREENSHOT_DIR || '/home/johan/Documents/Codex/2026-12-20/let/outputs/app-preview';
await mkdir(screenshotDir, { recursive: true });

function installFixture(options) {
  const user = { id: '98767000-0000-4000-8000-000000000001', email: 'startup@example.invalid', user_metadata: { full_name: 'Startup tester' }, app_metadata: { provider: 'google' } };
  const profile = { id: user.id, display_name: 'Startup tester', home_city: 'Oslo', completed_count: 0 };
  const f = window.startupFixture = { options, calls: [], user: options.signedIn === false ? null : user, profile: options.newProfile ? null : profile, listeners: {}, appListeners: {} };
  if (options.pendingRoute) sessionStorage.setItem('pending-route', JSON.stringify(options.pendingRoute));
  const never = () => new Promise(() => {});
  let authCallback;
  f.emit = (event, nextUser = user) => { f.user = nextUser; authCallback(event, nextUser ? { user: nextUser } : null); };
  f.releaseProfile = () => { f.options.profileMode = 'ready'; f.profileWaiter?.(); };
  function query(table) {
    let operation = 'select', payload;
    const q = {
      select() { return q; }, eq() { return q; }, order() { return q; }, is() { return q; }, in() { return q; }, or() { return q; }, limit() { return q; }, maybeSingle() { return q; }, single() { return q; },
      insert(value) { operation = 'insert'; payload = value; return q; },
      upsert(value) { operation = 'upsert'; payload = value; return q; },
      update(value) { operation = 'update'; payload = value; return q; },
      delete() { operation = 'delete'; return q; },
      async then(resolve, reject) {
        try {
          f.calls.push({ table, operation, payload });
          if (table === 'profiles') {
            if (f.options.profileMode === 'pending') await new Promise(done => { f.profileWaiter = done; });
            if (f.options.profileMode === 'fail') return resolve({ data: null, error: { message: 'Profile unavailable' } });
            if (operation === 'insert') {
              f.profile = profile;
              if (f.options.duplicateProfile) return resolve({ data: null, error: { code: '23505', message: 'Profile already exists' } });
            }
            return resolve({ data: f.profile, error: null });
          }
          if (table === 'activities' && f.options.activityError) return resolve({ data: null, error: { message: 'Fixture offline' } });
          if (table === 'activities' && f.options.seedActivity) return resolve({ data: [{
            id: '98767000-0000-4000-8000-000000000002', creator_id: '98767000-0000-4000-8000-000000000004',
            title: 'Morning walk', description: 'A relaxed walk through the park.', category: 'Walk', categories: ['Walk'], city: 'Oslo', meeting_spot: 'Park entrance',
            activity_date: new Date(Date.now() + 86400000).toISOString().slice(0, 10), start_time: '10:00', end_time: '11:00', max_people: 4, status: 'open',
            host: { display_name: 'Alex', completed_count: 1 },
          }], error: null });
          if (table === 'public_moments') return resolve({ data: [{ id: '98767000-0000-4000-8000-000000000003', activity_id: '98767000-0000-4000-8000-000000000002', author_id: '98767000-0000-4000-8000-000000000004', reflection: 'Preview this shared experience before approving.', participant_ids: [user.id, '98767000-0000-4000-8000-000000000004'], approved_by: ['98767000-0000-4000-8000-000000000004'], declined_by: [], content_revision: '98767000-0000-4000-8000-000000000005', is_published: false, author: { display_name: 'Other participant' }, activity: { title: 'Fixture walk', category: 'Walk', city: 'Oslo' } }], error: null });
          if (!['activities', 'activity_participant_counts', 'activity_like_counts', 'activity_likes', 'participants', 'blocked_users', 'activity_notifications'].includes(table)) throw new Error(`Unexpected fixture table ${table}`);
          return resolve({ data: [], error: null });
        } catch (error) { reject(error); }
      },
    };
    return q;
  }
  const client = {
    auth: {
      onAuthStateChange(callback) { f.calls.push({ auth: 'onAuthStateChange' }); authCallback = callback; return { data: { subscription: { unsubscribe() {} } } }; },
      async getSession() {
        f.calls.push({ auth: 'getSession' });
        const attempts = Number(sessionStorage.getItem('startup-session-attempts') || 0);
        sessionStorage.setItem('startup-session-attempts', String(attempts + 1));
        if (options.terminalSession && attempts === 0) {
          f.emit('SIGNED_OUT', null);
          return { data: { session: null }, error: { name: 'AuthApiError', code: 'refresh_token_not_found', status: 400, message: 'Invalid refresh token.' } };
        }
        if (options.sessionErrorOnce && attempts === 0) return { data: { session: null }, error: { message: 'Transient refresh outage' } };
        return { data: { session: f.user ? { user: f.user } : null }, error: null };
      },
      async getUser() { f.calls.push({ auth: 'getUser' }); throw new Error('Startup must not fetch a remote auth user'); },
      async signInWithOAuth({ provider }) { f.calls.push({ auth: 'signInWithOAuth', provider }); return { data: { url: 'https://oauth.example.invalid/authorize' }, error: null }; },
      async exchangeCodeForSession() { f.emit('SIGNED_IN'); return { data: { user, session: { user } }, error: null }; },
      async signOut() { f.calls.push({ auth: 'signOut' }); f.emit('SIGNED_OUT', null); return { error: null }; },
    },
    from: query,
    async rpc(name, args) {
      f.calls.push({ rpc: name, args });
      if (name === 'register_push_device') {
        if (options.push === 'bind-pending') return never();
        if (options.push === 'bind-fail') return { data: null, error: { message: 'Binding unavailable' } };
      }
      if (name === 'get_notification_preferences') return { data: { enabled: true, new_activities: true, new_posts: true, activity_categories: [] }, error: null };
      return { data: null, error: null };
    },
    functions: { invoke: async () => ({ data: { saved: true }, error: null }) },
    channel() { const channel = { on: () => channel, subscribe: () => channel, unsubscribe: async () => {} }; return channel; },
    removeChannel: async () => {},
  };
  f.client = client;
  window.createStartupClient = (_url, _key, config) => { f.calls.push({ client: config }); return client; };
  const push = {
    async addListener(name, callback) { f.listeners[name] = callback; return { remove: async () => {} }; },
    checkPermissions: async () => ({ receive: 'granted' }),
    async requestPermissions() { throw new Error('Startup must never prompt for permission'); },
    async register() {
      f.calls.push({ push: 'register' });
      if (options.push === 'register-pending') return never();
      if (options.push === 'register-fail') throw new Error('OS registration unavailable');
    },
    createChannel: async () => {}, unregister: async () => {}, removeAllDeliveredNotifications: async () => {},
  };
  if (options.push?.startsWith('bind-')) localStorage.setItem('wannajoin_push_token', JSON.stringify({ platform: 'ios', token: 'fixture-token-only' }));
  window.Capacitor = {
    isNativePlatform: () => true, getPlatform: () => 'ios',
    Plugins: {
      PushNotifications: push,
      StatusBar: { setStyle: () => { if (options.nativeShellThrows) throw new Error('Status bar unavailable'); return Promise.resolve(); }, setBackgroundColor: () => { if (options.nativeShellThrows) throw new Error('Status bar unavailable'); return Promise.resolve(); } },
      App: { addListener: (name, callback) => { if (options.nativeShellThrows && name === 'backButton') throw new Error('Back button unavailable'); f.appListeners[name] = callback; return Promise.resolve({ remove: async () => {} }); }, getLaunchUrl: async () => ({}), getInfo: async () => ({ version: '1.0', build: '15' }), exitApp: async () => {} },
      Browser: { open: async () => { await f.appListeners.appUrlOpen({ url: 'app.wannajoin.mobile://auth-callback?code=fixture-only' }); }, close: async () => {} },
    },
  };
}

async function scenario(name, options, check) {
  if (process.env.STARTUP_SCENARIO && !name.includes(process.env.STARTUP_SCENARIO)) return;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const blockedRequests = [], errors = [];
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(origin).origin) { blockedRequests.push(url.origin); return route.abort(); }
    if (url.pathname === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='https://fixture.example.invalid'; export const SUPABASE_ANON_KEY='fixture-only'; export const isLiveConfigured=()=>true;" });
    if (url.pathname === '/vendor/supabase.js') return route.fulfill({ contentType: 'text/javascript', body: 'export const createClient=(...args)=>window.createStartupClient(...args);' });
    return route.continue();
  });
  await context.addInitScript(installFixture, options);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(origin);
    await check(page);
    assert.deepEqual(errors, [], `${name}: runtime errors`);
    assert.deepEqual(blockedRequests, [], `${name}: attempted external requests`);
    assert.equal(await page.evaluate(() => startupFixture.calls.some(call => call.auth === 'getUser')), false, `${name}: remote getUser was called`);
    console.log(`PASS: ${name}`);
  } catch (error) {
    if (process.env.STARTUP_SCENARIO) console.error(await page.locator('#app-view').innerText());
    throw error;
  } finally { await context.close(); }
}
const activities = page => page.locator('#create-activity').waitFor();
const login = async page => {
  await page.locator('#live-signin-card').waitFor();
  assert.equal(await page.locator('[data-oauth-provider]').count(), 2);
  assert.equal(await page.locator('.bottom-nav').isVisible(), false);
  assert.equal(await page.locator('#profile-button').isVisible(), false);
  assert.equal(await page.locator('input[type="email"], input[type="password"]').count(), 0);
};
try {
  await scenario('signed-out cold launch shows social login and preserves age/Terms consent', { signedIn: false }, async page => {
    await login(page);
    await page.screenshot({ path: `${screenshotDir}/build15-startup-login.png` });
    await page.locator('[data-oauth-provider="google"]').click();
    assert.equal(await page.evaluate(() => startupFixture.calls.some(call => call.auth === 'signInWithOAuth')), false);
    assert.match(await page.locator('#toast-root').innerText(), /18 or older/);
    await page.locator('#live-terms-agree').check();
    await page.locator('[data-oauth-provider="google"]').click();
    await activities(page);
    assert.equal(await page.locator('.bottom-nav').isVisible(), true);
  });
  for (const profileMode of ['pending', 'fail']) await scenario(`signed-in cold launch opens Activities despite ${profileMode} profile setup`, { profileMode }, async page => {
    await activities(page);
    assert.equal(await page.locator('#live-signin-card').count(), 0);
    assert.equal(await page.evaluate(() => startupFixture.calls.filter(call => call.table === 'profiles').length), 1);
  });
  await scenario('repeated same-user sign-in keeps an open form; sign-out returns to social login', {}, async page => {
    await activities(page); await page.locator('#create-activity').click();
    await page.locator('#post-title').fill('Keep my draft');
    await page.evaluate(async () => {
      startupFixture.emit('SIGNED_IN');
      // LiveStore deliberately delivers auth callbacks outside the SDK callback.
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    await page.waitForFunction(() => document.querySelector('#post-title')?.value === 'Keep my draft');
    await page.locator('#profile-button').click(); await page.locator('#btn-sign-out').click();
    await login(page);
  });
  await scenario('approval notification destination survives signed-out startup and OAuth sign-in', { signedIn: false }, async page => {
    await login(page);
    await page.waitForFunction(() => typeof startupFixture.listeners.pushNotificationActionPerformed === 'function');
    await page.evaluate(id => startupFixture.listeners.pushNotificationActionPerformed({ notification: { data: { notification_kind: 'post_approval_requested', post_id: id } } }), postId);
    await page.waitForFunction(id => JSON.parse(sessionStorage.getItem('pending-route') || '{}').params?.postId === id, postId);
    await page.locator('#live-terms-agree').check(); await page.locator('[data-oauth-provider="apple"]').click();
    await page.locator(`[data-post-id="${postId}"] [data-approve-moment]`).waitFor();
    assert.match(await page.locator('#pending-posts').innerText(), /Preview this shared experience before approving/);
    assert.equal(await page.locator('[data-tab="feed"]').getAttribute('aria-current'), 'page');
  });
  for (const push of ['bind-pending', 'bind-fail', 'register-pending', 'register-fail']) await scenario(`${push} does not block the first screen`, { push }, async page => {
    await activities(page);
    await page.waitForFunction(mode => startupFixture.calls.some(call => mode.startsWith('bind-') ? call.rpc === 'register_push_device' : call.push === 'register'), push);
  });
  await scenario('transient session refresh error offers retry without showing a false signed-out state', { sessionErrorOnce: true }, async page => {
    await page.locator('#retry-start').waitFor();
    assert.equal(await page.locator('#live-signin-card').count(), 0);
    assert.equal(await page.locator('.bottom-nav').isVisible(), false);
    assert.equal(await page.locator('#profile-button').isVisible(), false);
    assert.match(await page.locator('#app-view').innerText(), /Could not restore your sign-in/);
    await page.evaluate(() => { localStorage.setItem('fixture-preserved-session', 'retained'); window.beforeStartupRetry = true; });
    await page.locator('#retry-start').click(); await activities(page);
    assert.equal(await page.evaluate(() => localStorage.getItem('fixture-preserved-session')), 'retained');
    assert.equal(await page.evaluate(() => Boolean(window.beforeStartupRetry)), false, 'Retry uses a fresh SDK instance rather than its cached refresh failure');
    assert.equal(await page.evaluate(() => startupFixture.calls.some(call => call.auth === 'signOut')), false);
  });
  await scenario('terminal invalid session opens social login and preserves a pending approval target', { terminalSession: true, pendingRoute: { tab: 'feed', params: { postId } } }, async page => {
    await login(page);
    assert.equal(await page.locator('#retry-start').count(), 0);
    assert.ok(await page.evaluate(() => startupFixture.calls.filter(call => call.auth === 'getSession').length <= 2));
    assert.equal(await page.evaluate(() => startupFixture.calls.some(call => call.auth === 'signOut')), false);
    assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('pending-route') || '{}').params?.postId), postId);
    await page.locator('#live-terms-agree').check();
    await page.locator('[data-oauth-provider="google"]').click();
    await page.locator(`[data-post-id="${postId}"] [data-approve-moment]`).waitFor();
    assert.equal(await page.locator('[data-tab="feed"]').getAttribute('aria-current'), 'page');
  });
  await scenario('optional native shell failures cannot turn a restored session into an auth error', { nativeShellThrows: true }, async page => {
    await activities(page);
    assert.equal(await page.locator('#retry-start, #live-signin-card').count(), 0);
    assert.equal(await page.locator('.bottom-nav').isVisible(), true);
    assert.equal(await page.evaluate(() => startupFixture.calls.some(call => call.auth === 'signOut')), false);
  });
  await scenario('signed-in activity read failure retries locally without restarting auth', { activityError: true, seedActivity: true }, async page => {
    await page.locator('#retry-view').waitFor();
    assert.equal(await page.locator('#app-view h1').innerText(), 'Activities');
    assert.equal(await page.locator('#live-signin-card, #retry-start').count(), 0);
    assert.equal(await page.locator('.bottom-nav').isVisible(), true);
    const authBefore = await page.evaluate(() => startupFixture.calls.filter(call => call.client || call.auth));
    await page.evaluate(() => { startupFixture.options.activityError = false; });
    await page.locator('#retry-view').click();
    await activities(page);
    await page.getByText('Morning walk', { exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => startupFixture.calls.filter(call => call.client || call.auth)), authBefore);
    assert.equal(authBefore.filter(call => call.client).length, 1);
    assert.equal(authBefore.filter(call => call.auth === 'onAuthStateChange').length, 1);
    assert.equal(authBefore.filter(call => call.auth === 'getSession').length, 1);
    await page.screenshot({ path: `${screenshotDir}/build15-startup-activities.png` });
  });
  await scenario('first-signup fast join waits for coalesced profile creation', { newProfile: true, profileMode: 'pending' }, async page => {
    await activities(page);
    await page.evaluate(async () => { const { store } = await import('/js/store.js'); window.joinTask = store.joinActivity('98767000-0000-4000-8000-000000000002'); });
    assert.equal(await page.evaluate(() => startupFixture.calls.some(call => call.table === 'participants' && call.operation === 'upsert')), false);
    await page.evaluate(() => startupFixture.releaseProfile());
    await page.evaluate(() => window.joinTask);
    const calls = await page.evaluate(() => startupFixture.calls);
    assert.equal(calls.filter(call => call.table === 'profiles' && call.operation === 'insert').length, 1);
    assert.equal(calls.filter(call => call.table === 'participants' && call.operation === 'upsert').length, 1);
  });
  await scenario('concurrent profile insertion is recovered before the first join', { newProfile: true, duplicateProfile: true }, async page => {
    await activities(page);
    await page.evaluate(async () => { const { store } = await import('/js/store.js'); await store.joinActivity('98767000-0000-4000-8000-000000000002'); });
    const calls = await page.evaluate(() => startupFixture.calls);
    assert.equal(calls.filter(call => call.table === 'profiles' && call.operation === 'insert').length, 1);
    assert.ok(calls.filter(call => call.table === 'profiles' && call.operation === 'select').length >= 2);
  });
} finally { await browser.close(); }
