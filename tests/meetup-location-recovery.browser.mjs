// Local fixtures only: no live account, location, or server writes.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:3010';
await context.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='';export const SUPABASE_ANON_KEY='';export const isLiveConfigured=()=>false;" }));
await context.route('**/meetup-location-fixture', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><main id="app-view" class="app-view"></main>' }));
const page = await context.newPage();
const runtimeErrors = [];
page.on('pageerror', error => runtimeErrors.push(error.message));
const confirm = () => page.locator('[data-confirm="meetup-fixture"]');
const recovery = () => page.locator('[data-checkin-error="meetup-fixture"]');
const calls = kind => page.evaluate(kind => fixture.calls.filter(call => call[0] === kind), kind);
const render = async () => {
  await page.evaluate(() => fixture.render());
  if (!(await page.locator('[data-meetup="meetup-fixture"]').evaluate(card => card.open))) await page.locator('[data-meetup="meetup-fixture"] > summary').click();
};
try {
  await page.goto(`${origin}/meetup-location-fixture`);
  await page.clock.install();
  await page.evaluate(async () => {
    const { store } = await import('/js/store.js');
    const { renderActive, cleanupActiveResources } = await import('/js/ui/active.js');
    const f = window.fixture = { calls: [], mode: 'denied', failReads: false, failSubmit: false, failRefresh: false, confirmed: false };
    f.activity = { id: 'meetup-fixture', creator_id: 'host', title: 'Meetup recovery test', city: 'Oslo', meeting_spot: 'Park entrance', activity_date: '2099-01-02', start_time: '18:00', end_time: '19:00', status: 'open', is_phone_call: false,
      my_participation: { status: 'joined', checked_in_at: null, met_confirmed_at: null }, participants: [{ user_id: 'host', display_name: 'Alex', status: 'joined' }, { user_id: 'guest', display_name: 'Sam', status: 'joined' }] };
    f.position = { coords: { latitude: 59.91273, longitude: 10.74609, accuracy: 12 }, timestamp: Date.now() };
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { Geolocation: {
      checkPermissions: async () => ({ location: f.mode === 'denied' ? 'denied' : 'granted' }),
      requestPermissions: async () => { f.calls.push(['permission']); return { location: f.mode === 'denied' ? 'denied' : 'granted' }; },
      getCurrentPosition: async () => {
        f.calls.push(['gps']);
        if (f.mode === 'pending') return new Promise(resolve => { f.resolvePosition = resolve; });
        if (f.mode === 'unavailable') throw Object.assign(new Error('Unavailable'), { code: 'OS-PLUG-GLOC-0002' });
        return f.position;
      },
    } } };
    store.isDemoMode = () => false;
    store.getSessionUser = async () => ({ id: 'guest' });
    store.listActivities = async () => { f.calls.push(['read']); if (f.failReads) throw new Error('Network unavailable'); return [structuredClone(f.activity)]; };
    store.listPublicMoments = async () => [];
    store.submitCheckIn = async (id, gps) => {
      f.calls.push(['submit', id, gps]);
      if (f.failSubmit) throw new Error('Could not save your confirmation. Try again.');
      f.activity.my_participation.checked_in_at = new Date().toISOString();
      if (f.confirmed) { f.activity.my_participation.met_confirmed_at = new Date().toISOString(); f.activity.status = 'active'; }
      if (f.failRefresh) f.failReads = true;
      return { confirmed: f.confirmed };
    };
    f.ctx = { navigate: (...args) => f.calls.push(['navigate', ...args]), showToast: (...args) => f.calls.push(['toast', ...args]), refreshNotifications() {} };
    f.render = () => renderActive(document.querySelector('#app-view'), f.ctx);
    f.cleanup = cleanupActiveResources;
  });
  await render();
  const readsBefore = (await calls('read')).length;
  await page.evaluate(() => { fixture.failReads = true; });
  await confirm().click();
  await page.getByRole('button', { name: 'Try again', exact: true }).waitFor();
  assert.equal(await confirm().isEnabled(), true);
  assert.equal(await confirm().getAttribute('aria-busy'), null);
  assert.match(await recovery().innerText(), /Privacy.*Security.*Location Services/);
  assert.doesNotMatch(await recovery().innerText(), /Apps.*Permissions/);
  assert.equal((await calls('read')).length, readsBefore, 'Denied GPS must recover without a network refresh');
  assert.equal((await calls('submit')).length, 0);
  assert.equal((await calls('gps')).length, 0);
  assert.equal((await calls('toast')).length, 0, 'One inline error is enough');
  await confirm().click();
  assert.equal(await confirm().innerText(), 'Try again');
  assert.equal((await calls('read')).length, readsBefore);
  await page.clock.fastForward(20001);
  assert.equal((await calls('read')).length, readsBefore, 'Automatic refresh must preserve the recoverable error while offline');
  await confirm().click();
  assert.equal(await confirm().innerText(), 'Try again');
  assert.equal(await confirm().isEnabled(), true);
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `Recovery overflows at ${width}px`);
    assert.equal(await confirm().isEnabled(), true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  if (process.env.SCREENSHOT_PATH) await page.screenshot({ path: process.env.SCREENSHOT_PATH, fullPage: true });
  console.log('PASS: iPhone denial shows correct recovery and an enabled retry immediately and across refresh ticks, even offline.');

  await page.evaluate(() => { fixture.failReads = false; fixture.mode = 'granted'; });
  await confirm().click();
  await page.getByRole('button', { name: 'Check in again', exact: true }).waitFor();
  assert.equal(await recovery().isVisible(), false);
  const first = (await calls('submit'))[0];
  assert.equal(first[1], 'meetup-fixture');
  assert.equal(first[2].lat, 59.91273);
  assert.equal(first[2].lng, 10.74609);
  assert.equal(first[2].accuracy, 12);
  assert.match(await page.locator('[data-meetup] .pill').innerText(), /Waiting for confirmation/);
  assert.equal(await page.locator('[data-complete]').count(), 0);
  console.log('PASS: allowing permission then retrying saves real coordinates, clears the error, and still waits for the other participant.');

  await page.evaluate(() => { fixture.failSubmit = true; });
  await confirm().click();
  assert.equal(await confirm().innerText(), 'Try again');
  assert.match(await recovery().innerText(), /Could not save your confirmation/);
  assert.equal(await confirm().isEnabled(), true);
  await page.evaluate(() => { fixture.failSubmit = false; fixture.mode = 'pending'; });
  await confirm().click();
  await page.waitForFunction(() => Boolean(fixture.resolvePosition));
  assert.equal(await confirm().innerText(), 'Checking location…');
  await page.clock.fastForward(12001);
  await page.getByRole('button', { name: 'Try again', exact: true }).waitFor();
  const submittedBeforeLate = (await calls('submit')).length;
  await page.evaluate(() => fixture.resolvePosition(fixture.position));
  await page.waitForTimeout(30);
  assert.equal((await calls('submit')).length, submittedBeforeLate);
  assert.equal(await confirm().isEnabled(), true);
  console.log('PASS: failed saves and a native GPS timeout unlock retry; a late GPS result cannot check in.');

  await page.evaluate(() => { fixture.mode = 'granted'; fixture.failRefresh = true; });
  await confirm().click();
  await page.getByRole('button', { name: 'Refresh meetup', exact: true }).first().waitFor();
  assert.equal(await confirm().innerText(), 'Refresh meetup');
  assert.equal(await confirm().isEnabled(), true);
  assert.match(await recovery().innerText(), /confirmation is saved/);
  const savedBeforeRefresh = (await calls('submit')).length;
  await confirm().click();
  assert.deepEqual((await calls('navigate')).at(-1), ['navigate', 'active']);
  assert.equal((await calls('submit')).length, savedBeforeRefresh);
  await page.evaluate(() => { fixture.failRefresh = false; fixture.failReads = false; });
  await render();
  console.log('PASS: a saved confirmation with failed refresh offers a refresh action, without submitting GPS twice.');

  await page.evaluate(() => { fixture.mode = 'pending'; fixture.resolvePosition = null; });
  await confirm().click();
  await page.waitForFunction(() => Boolean(fixture.resolvePosition));
  const beforeLeave = (await calls('submit')).length;
  await page.evaluate(() => { fixture.cleanup(); document.querySelector('#app-view').innerHTML = '<h1>Activities</h1>'; fixture.resolvePosition(fixture.position); });
  await page.waitForTimeout(30);
  assert.equal((await calls('submit')).length, beforeLeave);
  assert.equal(await page.locator('h1').innerText(), 'Activities');
  console.log('PASS: leaving during GPS does not overwrite the new screen or submit a stale check-in.');

  await page.evaluate(() => { fixture.mode = 'denied'; fixture.activity.is_phone_call = true; fixture.confirmed = true; });
  await render();
  const gpsBeforePhone = (await calls('gps')).length;
  await confirm().click();
  await page.locator('[data-complete]').waitFor();
  assert.equal((await calls('gps')).length, gpsBeforePhone);
  assert.deepEqual((await calls('submit')).at(-1)[2], {});
  assert.equal(await page.locator('[data-meetup] .pill').innerText(), 'Together');
  await page.evaluate(() => fixture.cleanup());
  assert.deepEqual(runtimeErrors, []);
  console.log('PASS: phone calls confirm without GPS; completion appears only after confirmed-together status.');
} finally { await browser.close(); }
