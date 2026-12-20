import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:3010';
await context.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='';export const SUPABASE_ANON_KEY='';export const isLiveConfigured=()=>false;" }));
await context.route('**/post-notification-test', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><link rel="stylesheet" href="/styles.css"><main id="app-view"></main>' }));
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto(`${origin}/post-notification-test`);
  await page.evaluate(async () => {
    const { store } = await import('/js/store.js');
    const { renderFeed } = await import('/js/ui/feed.js');
    const moment = { activity_id: 'activity', author_id: 'other', activity_title: 'A good walk', category: 'Walk', city: 'Oslo', activity_date: '2026-12-20', participant_ids: ['me', 'other'], participant_names: ['Alex', 'Julie'], approved_by: ['me', 'other'], reflection: 'Fresh air and good company.', published_at: '2026-12-20T18:00:00Z' };
    const note = (id, post_id, created_at = '2026-12-20T18:00:00Z') => ({ id, post_id, activity_id: 'activity', kind: 'post_published', created_at, read_at: null });
    const f = window.fixture = { calls: [], refreshed: 0, notifications: [note('visible', 'published'), note('draft', 'pending'), note('missing', 'removed')], posts: [{ ...moment, id: 'published', is_published: true }, { ...moment, id: 'pending', is_published: false }] };
    store.getSessionUser = async () => ({ id: 'me' });
    store.listNotifications = async () => f.notifications.map(row => ({ ...row }));
    store.listPublicMoments = async () => {
      // A notification arriving after the read snapshot must not be consumed.
      f.notifications.push(note('arrived-during-fetch', 'published', '2026-12-20T18:00:01Z'));
      return f.posts;
    };
    store.markPostNotificationsRead = async (id, cutoff) => {
      f.calls.push([id, cutoff]);
      f.notifications.filter(n => n.post_id === id && n.created_at <= cutoff).forEach(n => { n.read_at = cutoff; });
    };
    f.ctx = { params: { postId: 'published' }, navigate: () => {}, refreshNotifications: () => { f.refreshed++; } };
    await renderFeed(document.querySelector('#app-view'), f.ctx);
  });
  assert.equal(await page.locator('[data-post-id="published"]').count(), 1);
  assert.equal(await page.locator('[data-post-id="pending"]').count(), 1);
  assert.equal(await page.locator('[data-post-id="pending"]').isVisible(), false, 'Unfocused, already-approved drafts stay collapsed');
  const state = await page.evaluate(() => ({ calls: fixture.calls, unread: fixture.notifications.filter(n => !n.read_at).map(n => n.id), refreshed: fixture.refreshed }));
  assert.deepEqual(state.calls, [['published', '2026-12-20T18:00:00Z']]);
  assert.deepEqual(state.unread, ['draft', 'missing', 'arrived-during-fetch']);
  assert.equal(state.refreshed, 1);
  await page.evaluate(async () => {
    const { store } = await import('/js/store.js');
    store.listNotifications = async () => { throw new Error('Temporary notification outage'); };
    await (await import('/js/ui/feed.js')).renderFeed(document.querySelector('#app-view'), fixture.ctx);
  });
  assert.equal(await page.locator('[data-post-id="published"]').count(), 1);
  assert.deepEqual(errors, []);
  console.log('PASS: public-post deep-link target, scoped read cutoff, concurrent/unpublished/unavailable notice preservation and notification outage tolerance.');
} finally { await browser.close(); }
