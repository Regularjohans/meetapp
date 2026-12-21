// Real vendored Leaflet; local form/store fixtures and intercepted tiles only.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:3010';
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
const requests = [], external = [];
let failTiles = false;
await context.route('**/*', async route => {
  const request = route.request(), url = new URL(request.url());
  requests.push({ path: url.pathname, host: url.hostname, headers: await request.allHeaders() });
  if (url.hostname === 'tile.openstreetmap.org') {
    if (failTiles) return route.abort();
    return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64'), headers: { 'Cache-Control': 'max-age=604800' } });
  }
  if (url.origin !== new URL(origin).origin) { external.push(url.origin); return route.abort(); }
  if (url.pathname === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='';export const SUPABASE_ANON_KEY='';export const isLiveConfigured=()=>false;" });
  if (url.pathname === '/map-fixture') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><main id="app-view"></main><div id="modal-root"></div>' });
  return route.continue();
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.setDefaultTimeout(6000);
const openMap = async () => { await page.locator('#post-pin-location').click(); await page.locator('#meeting-map-canvas.leaflet-container').waitFor(); };
const lastPayload = () => page.evaluate(() => fixture.calls[fixture.calls.length - 1]);
const render = edit => page.evaluate(edit => fixture.render(edit), edit);
const save = async () => { await page.locator('#post-submit-btn').click(); return lastPayload(); };
try {
  await page.goto(`${origin}/map-fixture`);
  await page.evaluate(async () => {
    const { store } = await import('/js/store.js');
    const { renderPost } = await import('/js/ui/post.js');
    const f = window.fixture = { calls: [], gps: 0, gpsMode: 'ready' };
    f.activity = { id: 'fixture-walk', creator_id: 'host', title: 'Meet away from home', description: 'Keep my draft.', city: 'London', meeting_spot: 'West gate', meeting_lat: 51.5074, meeting_lng: -0.1278, activity_date: '2099-02-03', start_time: '17:15', end_time: '18:45', category: 'Walk', categories: ['Walk'], max_people: 4, status: 'open', updated_at: '2026-12-21T12:00:00Z' };
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition(success, failure) {
      f.gps++; const result = () => success({ coords: { latitude: 59.91273, longitude: 10.74609, accuracy: 10 }, timestamp: Date.now() });
      if (f.gpsMode === 'pending') f.resolveGPS = result;
      else if (f.gpsMode === 'denied') failure({ code: 1 }); else result();
    } } });
    store.getSessionUser = async () => ({ id: 'host' });
    store.getProfile = async () => ({ home_city: 'London' });
    store.listActivities = async () => [structuredClone(f.activity)];
    store.createActivity = async payload => { f.calls.push(payload); return { id: 'fixture-new' }; };
    store.updateActivity = async (id, payload) => { f.calls.push(payload); return { id, ...payload }; };
    f.ctx = { params: {}, navigate() {}, showToast() {}, requireAuth() {}, closeModal() { document.getElementById('modal-root').replaceChildren(); }, showModal(html) {
      document.getElementById('modal-root').innerHTML = `<div class="modal-backdrop" id="modal-backdrop"><div class="modal-card" role="dialog" aria-modal="true">${html}</div></div>`;
      document.getElementById('modal-backdrop').onclick = event => { if (event.target.id === 'modal-backdrop') f.ctx.closeModal(); };
    } };
    f.render = async editing => {
      f.ctx.closeModal(); f.ctx.params = editing ? { activityId: f.activity.id } : {};
      await renderPost(document.getElementById('app-view'), f.ctx);
      if (!editing) for (const [id, value] of Object.entries({ 'post-title': 'Meet away from home', 'post-description': 'Keep my draft.', 'post-city': 'London', 'post-spot': 'West gate', 'post-date': '2099-02-03' })) document.getElementById(id).value = value;
    };
  });
  await render(false);
  assert.equal((await save()).meeting_lat, null);
  assert.equal((await lastPayload()).meeting_spot, 'West gate');
  assert.equal(await page.evaluate(() => fixture.gps), 0);
  assert.equal(requests.some(r => /leaflet|meeting-map/.test(r.path)), false, 'Address-only entry loaded map assets');
  console.log('PASS: typed address saves independently; no map or GPS is requested.');

  await render(false); await openMap();
  assert.equal(await page.evaluate(() => fixture.gps), 0);
  assert.equal(await page.locator('#meeting-map-confirm').isEnabled(), false);
  await page.locator('#meeting-map-canvas').click({ position: { x: 130, y: 95 } });
  await page.locator('#meeting-map-confirm').click();
  await page.locator('#post-spot').fill('');
  const selected = await save();
  assert.ok(Number.isFinite(selected.meeting_lat) && Number.isFinite(selected.meeting_lng));
  assert.notEqual(selected.meeting_lat, 59.91273, 'A map tap used the phone location');
  assert.equal(selected.meeting_spot, ''); assert.equal(selected.description, 'Keep my draft.');
  const tileRequests = requests.filter(r => r.host === 'tile.openstreetmap.org');
  assert.ok(tileRequests.length > 0);
  assert.ok(tileRequests.every(r => r.headers.referer === `${new URL(origin).origin}/` && !r.headers['cache-control'] && !r.headers.pragma));
  console.log('PASS: arbitrary map tap saves a pin without GPS or an address; tile requests carry web attribution context and normal cache headers.');

  await render(true); await openMap();
  assert.equal(await page.locator('#meeting-map-confirm').isEnabled(), true);
  await page.locator('#meeting-map-confirm').click();
  assert.equal((await save()).meeting_lat, 51.5074);
  assert.equal((await lastPayload()).meeting_lng, -0.1278);
  await openMap(); await page.locator('#meeting-map-canvas').click({ position: { x: 80, y: 90 } });
  await page.locator('#meeting-map-cancel').click();
  assert.equal((await save()).meeting_lat, 51.5074);
  await openMap();
  await page.locator('#meeting-map-locate').click();
  await page.locator('#meeting-map-locate').getByText('Use my location', { exact: true }).waitFor();
  await page.locator('#meeting-map-confirm').click();
  assert.equal((await save()).meeting_lat, 59.91273);
  assert.equal(await page.evaluate(() => fixture.gps), 1);
  console.log('PASS: editing retains the exact saved pin; cancel discards movement; GPS is explicit.');

  await render(true); await openMap();
  await page.evaluate(() => { fixture.gpsMode = 'pending'; });
  await page.locator('#meeting-map-locate').click();
  await page.locator('#meeting-map-cancel').click();
  await page.evaluate(() => fixture.resolveGPS());
  assert.equal((await save()).meeting_lat, 51.5074);
  await openMap(); await page.locator('#meeting-map-locate').click();
  await render(false); await page.evaluate(() => fixture.resolveGPS());
  assert.equal((await save()).meeting_lat, null);
  assert.equal(await page.locator('#meeting-map-picker').count(), 0);
  console.log('PASS: cancelling or navigating away ignores late GPS and preserves the appropriate form.');

  await render(false); await openMap();
  await page.evaluate(() => { fixture.gpsMode = 'ready'; });
  await page.locator('#meeting-map-locate').click();
  await page.locator('#meeting-map-confirm').click();
  // A GPS jump changes zoom. Closing immediately must not leave a Leaflet
  // transition callback accessing the disposed map after its 250ms timeout.
  await page.waitForTimeout(350);
  assert.deepEqual(errors, []);
  await render(false);
  await openMap();
  await page.locator('.leaflet-control-zoom-in').press('Enter');
  assert.equal(await page.locator('#meeting-map-confirm').isEnabled(), false, 'Keyboard zoom selected a pin');
  await page.locator('#meeting-map-canvas').focus();
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  assert.equal(await page.locator('#meeting-map-confirm').isEnabled(), true);
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    const box = await page.locator('#meeting-map-canvas').boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width);
    assert.equal(await page.locator('.leaflet-control-attribution').isVisible(), true);
  }
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#meeting-map-picker').count(), 0);
  console.log('PASS: keyboard placement/dismissal and 320/390/430px layouts preserve visible attribution.');

  failTiles = true;
  await openMap();
  await page.locator('#meeting-map-error:not(.hidden)').waitFor();
  await page.locator('#meeting-map-cancel').click();
  assert.equal((await save()).meeting_spot, 'West gate');
  assert.deepEqual(errors, []); assert.deepEqual(external, []);
  console.log('PASS: unavailable tiles leave written meeting places usable; no external service or real account was contacted.');
} finally { await context.close(); await browser.close(); }
