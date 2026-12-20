import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await context.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='';export const SUPABASE_ANON_KEY='';export const isLiveConfigured=()=>false;" }));
await context.route('**/notification-settings-test', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><main id="app-view"></main>' }));
const page = await context.newPage(); const errors = [];
page.on('pageerror', error => errors.push(error.message));
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:3010';
async function render() {
  await page.evaluate(() => fixture.render());
  await page.locator('#me-notifications > summary').click();
}
async function save() { await page.locator('#me-notification-save').click(); await page.waitForFunction(() => !document.querySelector('#me-notification-save').disabled); }
async function choose(category) {
  if (await page.locator('#me-notification-category-toggle').getAttribute('aria-expanded') === 'false') await page.locator('#me-notification-category-toggle').click();
  await page.locator('#me-notification-category-search').fill(category);
  await page.getByRole('checkbox', { name: category, exact: true }).check();
}
try {
  await page.goto(`${origin}/notification-settings-test`);
  await page.evaluate(async () => {
    const { store } = await import('/js/store.js'); const { renderMe } = await import('/js/ui/me.js');
    const f = window.fixture = { calls: [], failSave: false, failLoad: false, permission: 'prompt', listeners: {},
      prefs: { enabled: true, new_activities: true, new_posts: true, activity_categories: [] } };
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {
      App: { getInfo: async () => ({ version: '1.0.11', build: '12' }), addListener: async () => ({ remove: async () => {} }) },
      PushNotifications: {
        addListener: async (name, callback) => { f.listeners[name] = callback; return { remove: async () => {} }; },
        checkPermissions: async () => ({ receive: f.permission }), createChannel: async () => {},
        requestPermissions: async () => { f.calls.push('prompt'); f.permission = 'granted'; return { receive: 'granted' }; },
        register: async () => { f.calls.push('register'); f.listeners.registration({ value: 'fixture-device-token' }); },
      },
    } };
    store.isDemoMode = () => false; store.getSessionUser = async () => ({ id: 'host', email: 'host@example.invalid' });
    store.getProfile = async () => ({ display_name: 'Johan', home_city: 'Oslo' }); store.listBlockedUsers = async () => [];
    store.getNotificationPreferences = async () => { if (f.failLoad) throw new Error('Offline'); return structuredClone(f.prefs); };
    store.setNotificationPreferences = async preferences => { f.calls.push(['save', structuredClone(preferences)]); if (f.failSave) throw new Error('Offline. Try again.'); f.prefs = structuredClone(preferences); return structuredClone(f.prefs); };
    store.registerPushDevice = async () => { f.calls.push('bind'); };
    f.render = () => renderMe(document.querySelector('#app-view'), { navigate: () => {}, showToast: (...args) => f.calls.push(['toast', ...args]) });
  });
  await render();
  for (const id of ['enabled', 'activities', 'posts']) assert.equal(await page.locator(`#me-notification-${id}`).isChecked(), true);
  assert.equal(await page.locator('#me-notification-category-hint').innerText(), 'All categories.');
  assert.equal(await page.locator('#me-enable-phone-notifications').isVisible(), true);
  assert.deepEqual(await page.evaluate(() => fixture.calls), []);
  for (const category of ['Tennis', 'Music', 'Food', 'Fun', 'Free', 'Pair', '2 on 2', 'Beginner', 'Movement', 'Running', 'Gym', 'Companion', 'Outdoors']) await choose(category);
  await page.locator('#me-notification-category-search').press('Escape');
  assert.equal(await page.locator('[data-category-remove]').count(), 13);
  await save(); await render();
  assert.equal(await page.locator('[data-category-remove]').count(), 13);
  assert.equal(await page.locator('#me-notification-category-hint').innerText(), 'Any selected category.');
  console.log('PASS: notification defaults are on; preferences accept more than twelve categories and persist after reopening.');

  await page.evaluate(() => { fixture.failSave = true; });
  await page.locator('#me-notification-posts').uncheck(); await save();
  assert.match(await page.locator('#me-notification-error').innerText(), /Offline/);
  assert.equal(await page.locator('#me-notification-posts').isChecked(), false);
  assert.equal(await page.evaluate(() => fixture.prefs.new_posts), true);
  await page.evaluate(() => { fixture.failSave = false; }); await render();
  assert.equal(await page.locator('#me-notification-posts').isChecked(), true);
  await page.locator('#me-notification-enabled').uncheck(); await save();
  assert.equal(await page.locator('#me-notification-activities').isEnabled(), false);
  await page.locator('#me-enable-phone-notifications').click();
  assert.match(await page.locator('#me-phone-status').innerText(), /Turn on notifications above/);
  assert.equal(await page.evaluate(() => fixture.calls.includes('prompt')), false);
  await page.locator('#me-notification-enabled').check(); await save();
  await page.locator('#me-enable-phone-notifications').click();
  await page.waitForFunction(() => document.querySelector('#me-phone-notifications').classList.contains('hidden'));
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call === 'prompt').length), 1);
  assert.equal(await page.evaluate(() => fixture.calls.includes('bind')), true);
  await render(); assert.equal(await page.locator('#me-phone-notifications').count(), 0);
  console.log('PASS: failed saves retain the draft; master off disables options and prevents permission prompts; only Enable asks the OS.');

  await page.locator('[data-category-clear]').click();
  await choose('Tennis'); await choose('Music'); await page.locator('#me-notification-category-search').press('Escape'); await save();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  if (process.env.SCREENSHOT_PATH) await page.screenshot({ path: process.env.SCREENSHOT_PATH, fullPage: true });
  await page.evaluate(() => { fixture.failLoad = true; }); await render();
  assert.equal(await page.locator('#me-notification-form').count(), 0);
  assert.equal(await page.locator('#me-notification-retry').isVisible(), true);
  await page.evaluate(() => { fixture.failLoad = false; }); await page.locator('#me-notification-retry').click();
  await page.locator('#me-notifications > summary').click();
  assert.equal(await page.locator('[data-category-remove]').count(), 2);
  await page.evaluate(() => { fixture.permission = 'denied'; }); await render();
  assert.match(await page.locator('#me-phone-status').innerText(), /phone’s settings/);
  assert.equal(await page.locator('#me-enable-phone-notifications').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS: profile remains within 390px, failed preference reads do not show false defaults, and denied permission gives settings guidance.');
} finally { await browser.close(); }
