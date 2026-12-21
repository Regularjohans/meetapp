// Local fixture only: no real account, content deletion or outbound requests.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:3010';
await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
await context.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='';export const SUPABASE_ANON_KEY='';export const isLiveConfigured=()=>false;" }));
await context.route('**/post-removal-test', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><main id="app-view" class="app-view"></main><div id="modal-root"></div>' }));
const page = await context.newPage(), errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto(`${origin}/post-removal-test`);
  await page.evaluate(async () => {
    const { store } = await import('/js/store.js');
    const { renderFeed } = await import('/js/ui/feed.js');
    const base = { activity_title: 'A shared meal', category: 'Food', city: 'Oslo', activity_date: '2026-12-21', reflection: 'A lovely evening.', participant_ids: ['author', 'partner'], participant_names: ['Author', 'Partner'], approved_by: ['author', 'partner'], declined_by: [], is_published: true };
    const f = window.fixture = { calls: [], fail: false, hold: false, posts: [{ ...base, id: 'own', author_id: 'author' }, { ...base, id: 'other', author_id: 'partner' }, { ...base, id: 'pending', author_id: 'author', is_published: false }] };
    store.isDemoMode = () => false;
    store.getSessionUser = async () => ({ id: 'author' });
    store.listNotifications = async () => [];
    store.listPublicMoments = async () => structuredClone(f.posts);
    store.deletePublicMoment = async id => {
      f.calls.push(id);
      if (f.hold) await new Promise(resolve => { f.resolve = resolve; });
      if (f.fail) throw new Error('Connection failed. Try again.');
      f.posts = f.posts.filter(p => p.id !== id); return { id };
    };
    f.ctx = { params: {}, showToast: message => { f.toast = message; }, refreshNotifications() {},
      showModal: html => { document.querySelector('#modal-root').innerHTML = `<div class="modal-backdrop"><div class="modal-card" role="dialog">${html}</div></div>`; },
      closeModal: () => { document.querySelector('#modal-root').replaceChildren(); }, navigate() {} };
    f.render = () => renderFeed(document.querySelector('#app-view'), f.ctx);
    await f.render();
  });
  assert.equal(await page.locator('[data-remove-post]').count(), 2);
  assert.equal(await page.locator('[data-post-id="other"] [data-remove-post]').count(), 0);
  assert.equal(await page.locator('[data-post-id="pending"] [data-remove-post]').count(), 1);
  if (!(await page.locator('[data-post-id="own"]').evaluate(card => card.open))) await page.locator('[data-post-id="own"] > summary').click();
  await page.locator('[data-post-id="own"] [data-post-menu] > summary').click();
  await page.locator('[data-remove-post="own"]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(await page.locator('[data-post-id="own"]').count(), 1);
  assert.deepEqual(await page.evaluate(() => fixture.calls), []);
  await page.evaluate(() => { fixture.fail = true; });
  if (!(await page.locator('[data-post-id="own"]').evaluate(card => card.open))) await page.locator('[data-post-id="own"] > summary').click();
  await page.locator('[data-post-id="own"] [data-post-menu] > summary').click();
  await page.locator('[data-remove-post="own"]').click();
  await page.locator('[data-remove-confirm]').click();
  await page.getByRole('alert').filter({ hasText: 'Connection failed. Try again.' }).waitFor();
  assert.equal(await page.locator('[data-post-id="own"]').count(), 1);
  assert.equal(await page.locator('[data-remove-confirm]').isEnabled(), true);
  await page.evaluate(() => { fixture.fail = false; });
  await page.locator('[data-remove-confirm]').click();
  await page.locator('[data-post-id="own"]').waitFor({ state: 'detached' });
  assert.equal(await page.locator('[data-post-id="other"]').count(), 1);
  assert.equal(await page.locator('[role="dialog"]').count(), 0);
  assert.equal(await page.evaluate(() => fixture.toast), 'Post removed.');
  await page.evaluate(async () => { fixture.posts = [{ ...fixture.posts[0], id: 'last', author_id: 'author' }]; await fixture.render(); });
  if (!(await page.locator('[data-post-id="last"]').evaluate(card => card.open))) await page.locator('[data-post-id="last"] > summary').click();
  await page.locator('[data-post-id="last"] [data-post-menu] > summary').click();
  await page.locator('[data-remove-post="last"]').click();
  await page.locator('[data-remove-confirm]').click();
  await page.getByText('No posts yet. Complete a meetup, then share your experience.', { exact: true }).waitFor();
  await page.evaluate(async () => { fixture.posts = [{ id: 'slow', author_id: 'author', is_published: true }]; fixture.hold = true; await fixture.render(); });
  if (!(await page.locator('[data-post-id="slow"]').evaluate(card => card.open))) await page.locator('[data-post-id="slow"] > summary').click();
  await page.locator('[data-post-id="slow"] [data-post-menu] > summary').click();
  await page.locator('[data-remove-post="slow"]').click();
  await page.locator('[data-remove-confirm]').click();
  await page.waitForFunction(() => Boolean(fixture.resolve));
  await page.evaluate(() => { fixture.ctx.closeModal(); document.querySelector('#app-view').innerHTML = '<h1>Activities</h1>'; fixture.resolve(); });
  await page.waitForTimeout(30);
  assert.equal(await page.locator('#app-view').innerText(), 'Activities');
  assert.deepEqual(errors, []);
  console.log('PASS: author-only published removal, cancel, failure/retry, preserved other posts, empty feed, and navigation during deletion.');
} finally { await browser.close(); }
