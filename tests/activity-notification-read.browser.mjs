import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await context.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='';export const SUPABASE_ANON_KEY='';export const isLiveConfigured=()=>false;" }));
await context.route('**/notice-read-test', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><main id="app-view"></main>' }));
const page = await context.newPage(); const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto(`${process.env.APP_ORIGIN || 'http://127.0.0.1:3010'}/notice-read-test`);
  await page.evaluate(async () => {
    const { store } = await import('/js/store.js');
    const { renderComments, cleanupCommentsResources } = await import('/js/ui/comments.js');
    const f = window.fixture = { calls: [], snapshotTaken: false, injectNew: true, notes: [
      { id: 'liked', kind: 'activity_liked', activity_id: 'activity', created_at: '2026-12-20T12:00:00.123456+00:00', read_at: null },
      { id: 'created', kind: 'activity_created', activity_id: 'activity', created_at: '2026-12-20T11:00:00.123456+00:00', read_at: null },
    ] };
    const activity = { id: 'activity', creator_id: 'host', title: 'Tennis', categories: ['Tennis'], city: 'Oslo', meeting_spot: 'Park',
      status: 'open', activity_date: '2099-01-01', start_time: '18:00', end_time: '19:00', max_people: 4, participant_count: 2,
      participants: [], updated_at: '2026-12-20T10:00:00Z', like_count: 1, liked_by_me: false };
    store.getSessionUser = async () => ({ id: 'host' }); store.getActivityMuted = async () => false;
    store.listActivities = async () => {
      if (f.snapshotTaken && f.injectNew) { f.injectNew = false; f.notes.unshift({ id: 'newer', kind: 'activity_joined', activity_id: 'activity', created_at: '2026-12-20T12:01:00.123456+00:00', read_at: null }); }
      return [structuredClone(activity)];
    };
    store.listNotifications = async () => { f.snapshotTaken = true; return structuredClone(f.notes.filter(note => !note.read_at)); };
    store.listActivityComments = async () => []; store.subscribeActivityComments = () => () => {};
    store.markActivityCommentsRead = async (...args) => f.calls.push(['comments', ...args]);
    store.markActivityUpdatesRead = async (...args) => f.calls.push(['updates', ...args]);
    store.markActivityEngagementRead = async (id, through) => {
      f.calls.push(['engagement', id, through]);
      for (const note of f.notes) if (['activity_liked', 'activity_joined'].includes(note.kind) && note.activity_id === id && note.created_at <= through) note.read_at = 'read';
    };
    store.markActivityDiscoveryRead = async (id, through) => {
      f.calls.push(['discovery', id, through]);
      for (const note of f.notes) if (note.kind === 'activity_created' && note.activity_id === id && note.created_at <= through) note.read_at = 'read';
    };
    f.render = async () => { cleanupCommentsResources(); await renderComments(document.querySelector('#app-view'), { params: { activityId: 'activity' }, navigate: () => {}, requireAuth: () => {}, showToast: () => {} }); };
    f.cleanup = cleanupCommentsResources;
  });
  await page.evaluate(() => fixture.render());
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call[0] === 'engagement')), [['engagement', 'activity', '2026-12-20T12:00:00.123456+00:00']]);
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call[0] === 'discovery')), [['discovery', 'activity', '2026-12-20T11:00:00.123456+00:00']]);
  assert.deepEqual(await page.evaluate(() => fixture.notes.filter(note => !note.read_at).map(note => note.id)), ['newer']);
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call[0] === 'updates').map(call => call[2])), ['2026-12-20T10:00:00Z']);
  console.log('PASS: activity engagement/discovery reads preserve separate exact fetched timestamps and leave a concurrent join unread.');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); fixture.calls = []; });
  await page.evaluate(() => fixture.render());
  assert.equal(await page.evaluate(() => fixture.calls.length), 0);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForFunction(() => fixture.calls.some(call => call[0] === 'engagement'));
  assert.deepEqual(await page.evaluate(() => fixture.calls.find(call => call[0] === 'engagement')), ['engagement', 'activity', '2026-12-20T12:01:00.123456+00:00']);
  await page.evaluate(() => fixture.cleanup());
  assert.deepEqual(errors, []);
  console.log('PASS: hidden activity views acknowledge no notices; visible refreshed details acknowledge only their newly fetched snapshot.');
} finally { await browser.close(); }
