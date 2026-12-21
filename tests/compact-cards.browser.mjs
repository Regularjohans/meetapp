// Isolated UI fixtures: no real accounts, location, posts, or outbound requests.
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Oslo', serviceWorkers: 'block' });
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:3010';
const html = (await readFile(new URL('../public/index.html', import.meta.url), 'utf8')).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
await context.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='';export const SUPABASE_ANON_KEY='';export const isLiveConfigured=()=>false;" }));
await context.route('**/compact-cards-fixture', route => route.fulfill({ contentType: 'text/html', body: html }));
const page = await context.newPage(), errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.clock.install({ time: new Date('2026-12-21T13:00:00+01:00') });
const render = (tab, params = {}) => page.evaluate(([tab, params]) => fixture.render(tab, params), [tab, params]);
const shot = async name => {
  if (!process.env.SCREENSHOT_DIR) return;
  await mkdir(process.env.SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/compact-cards-${name}.png` });
};
const assertSummary = async selector => {
  assert.equal(await page.locator(selector).locator(':scope > summary').locator('button, a, input').count(), 0);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `Overflow at ${width}px`);
  }
};
try {
  await page.goto(`${origin}/compact-cards-fixture`);
  await page.evaluate(async () => {
    const { store } = await import('/js/store.js');
    const { renderExplore } = await import('/js/ui/explore.js');
    const { renderFeed } = await import('/js/ui/feed.js');
    const { renderActive, cleanupActiveResources } = await import('/js/ui/active.js');
    const f = window.fixture = { calls: [], failConfirm: false, posts: [], notices: [] };
    const base = { creator_id: 'other', title: 'Tennis for beginners', description: 'Looking for another pair for a relaxed game. Bring a racket; we will bring tennis balls. Everyone is welcome, even if you have never played before.', city: 'Oslo', meeting_spot: 'Frogner tennis courts, by the main entrance', category: 'Tennis', categories: ['Tennis', 'Beginner', '2 on 2', 'Physical activity', 'Fun', 'Free'], activity_date: '2026-12-21', start_time: '18:00', end_time: '19:30', status: 'open', max_people: 4, participant_count: 2, like_count: 2, is_phone_call: true, my_participation: { status: 'joined', checked_in_at: null, met_confirmed_at: null }, participants: [{ user_id: 'me', display_name: 'Johan', status: 'joined' }, { user_id: 'other', display_name: 'Julie', status: 'joined' }] };
    f.activities = [{ ...base, id: 'tennis', is_phone_call: false, my_participation: null }, { ...base, id: 'call', title: 'A quick catch-up', categories: ['Phone Call'], category: 'Phone Call', start_time: '17:00', end_time: '17:30' }, { ...base, id: 'walk', title: 'Evening walk by the river', is_phone_call: false, category: 'Walk', categories: ['Walk', 'Outdoors'], start_time: '19:00', end_time: '20:00', meeting_spot: 'Bridge by the river' }, { ...base, id: 'history', title: 'Sunday coffee', status: 'completed', activity_date: '2026-12-20', my_participation: { status: 'joined', met_confirmed_at: '2026-12-20T12:00:00Z' } }];
    const post = { author_id: 'me', activity_title: 'Sunday coffee', city: 'Oslo', activity_date: '2026-12-20', category: 'Food', reflection: 'A lovely afternoon, good coffee and a long conversation. We found a quiet table by the window and ended up staying for two hours.', participant_ids: ['me', 'other'], participant_names: ['Johan', 'Julie'], approved_by: ['me', 'other'], declined_by: [], is_published: true, content_revision: 'revision-1' };
    f.posts = [{ ...post, id: 'own' }, { ...post, id: 'other', author_id: 'other', activity_title: 'A walk by the water', category: 'Walk' }];
    f.approval = { ...post, id: 'approval', author_id: 'other', author_name: 'Julie', approved_by: ['other'], is_published: false, reflection: 'Please read this entire shared experience. '.repeat(20) + 'Final sentence for your approval.' };
    f.notices = [{ kind: 'post_published', post_id: 'own', created_at: '2026-12-21T10:00:00.000001Z' }, { kind: 'post_published', post_id: 'other', created_at: '2026-12-21T10:00:00.000001Z' }];
    store.isDemoMode = () => false;
    store.getSessionUser = async () => ({ id: 'me' });
    store.listActivities = async () => structuredClone(f.activities);
    store.listPublicMoments = async () => structuredClone(f.posts);
    store.listNotifications = async () => structuredClone(f.notices);
    store.markPostNotificationsRead = async (...args) => f.calls.push(['read-post', ...args]);
    store.markPostApprovalRequestsRead = async (...args) => f.calls.push(['read-approval', ...args]);
    store.setActivityLiked = async (id, liked) => { f.calls.push(['like', id]); return { liked_by_me: liked, like_count: liked ? 3 : 2 }; };
    store.submitCheckIn = async id => { f.calls.push(['confirm', id]); if (f.failConfirm) throw new Error('Connection unavailable. Try again.'); f.activities.find(a => a.id === id).my_participation.checked_in_at = '2026-12-21T12:01:00Z'; return { confirmed: false }; };
    store.deletePublicMoment = async id => { f.calls.push(['remove', id]); f.posts = f.posts.filter(p => p.id !== id); return { id }; };
    store.approvePublicMoment = async (...args) => { f.calls.push(['approve', ...args]); throw new Error('Offline. Try again.'); };
    f.ctx = { params: {}, navigate: (...args) => f.calls.push(['navigate', ...args]), showToast: (...args) => f.calls.push(['toast', ...args]), refreshNotifications() {},
      showModal: html => { document.querySelector('#modal-root').innerHTML = `<div class="modal-backdrop"><div class="modal-card" role="dialog">${html}</div></div>`; },
      closeModal: () => document.querySelector('#modal-root').replaceChildren() };
    f.render = async (tab, params = {}) => {
      cleanupActiveResources(); f.ctx.params = params;
      document.querySelectorAll('[data-tab]').forEach(button => button.classList.toggle('is-active', button.dataset.tab === tab));
      await ({ explore: renderExplore, feed: renderFeed, active: renderActive })[tab](document.querySelector('#app-view'), f.ctx);
      window.scrollTo(0, 0);
    };
    f.cleanup = cleanupActiveResources;
  });

  await render('explore');
  await assertSummary('.activity-booking-card');
  const tennis = page.locator('.activity-booking-card').filter({ has: page.locator('[data-open-activity="tennis"]') });
  assert.equal(await tennis.evaluate(card => card.open), false);
  assert.equal(await tennis.locator('.card-description').isVisible(), false);
  assert.equal(await tennis.locator('summary .pill').count(), 2);
  assert.match(await tennis.locator('summary').innerText(), /\+4/);
  assert.ok((await tennis.boundingBox()).height < 150, 'A collapsed activity must remain compact on a phone');
  await shot('activities');
  await tennis.locator('summary').focus(); await page.keyboard.press('Enter');
  assert.equal(await tennis.locator('.card-description').isVisible(), true);
  await tennis.locator('[data-like-activity]').click();
  assert.equal(await tennis.locator('[data-like-activity]').getAttribute('aria-pressed'), 'true');
  assert.equal(await tennis.evaluate(card => card.open), true);
  await tennis.locator('[data-open-activity]').click();
  assert.deepEqual(await page.evaluate(() => fixture.calls.find(call => call[0] === 'navigate')), ['navigate', 'comments', { activityId: 'tennis', from: 'explore' }]);
  await tennis.locator('summary').focus(); await page.keyboard.press('Space');
  assert.equal(await tennis.evaluate(card => card.open), false);
  await page.locator('#explore-search-input').fill('Tennis for beginners');
  assert.equal(await page.locator('.activity-booking-card').count(), 1);

  await render('feed');
  await assertSummary('#published-posts .compact-card');
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call[0] === 'read-post')), []);
  assert.equal(await page.locator('[data-remove-post]').isVisible(), false);
  await shot('posts');
  await page.evaluate(() => fixture.notices.push({ kind: 'post_published', post_id: 'own', created_at: '2026-12-21T10:00:00.000002Z' }));
  await page.locator('[data-post-id="own"] > summary').click();
  await page.waitForFunction(() => fixture.calls.some(call => call[0] === 'read-post'));
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call[0] === 'read-post')), [['read-post', 'own', '2026-12-21T10:00:00.000001Z']]);
  await page.locator('[data-post-id="own"] [data-post-menu] > summary').click();
  await page.locator('[data-remove-post="own"]').click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(await page.locator('[data-post-id="own"]').count(), 1);
  await render('feed', { postId: 'other' });
  assert.equal(await page.locator('[data-post-id="other"] .moment-quote').isVisible(), true);
  assert.equal(await page.locator('[data-post-id="other"] [data-mod-moment]').isVisible(), true);
  await page.evaluate(() => { fixture.posts.push(fixture.approval); fixture.notices.push({ kind: 'post_approval_requested', post_id: 'approval', event_id: 'revision-1', created_at: '2026-12-21T11:00:00Z' }); });
  await render('feed', { postId: 'approval' });
  const approval = page.locator('[data-post-id="approval"]');
  assert.equal(await approval.evaluate(card => card.open), true);
  assert.match(await approval.locator('.moment-quote').innerText(), /Final sentence for your approval/);
  assert.equal(await approval.locator('.moment-quote').evaluate(el => el.scrollHeight <= el.clientHeight + 1), true);
  const textBox = await approval.locator('.moment-quote').boundingBox(), approveBox = await approval.locator('[data-approve-moment]').boundingBox();
  assert.ok(approveBox.y > textBox.y + textBox.height, 'Approval control must follow the complete preview');
  await approval.locator('[data-approve-moment]').click();
  await approval.getByRole('alert').filter({ hasText: 'Offline' }).waitFor();
  assert.equal(await approval.locator('.moment-quote').isVisible(), true);

  await page.evaluate(() => { fixture.posts = []; document.querySelector('#app-view').replaceChildren(); });
  await render('active');
  await assertSummary('[data-meetup], [data-history-meetup]');
  assert.equal(await page.locator('[data-confirm="call"]').isVisible(), false);
  await shot('meetups');
  await render('active', { activityId: 'call' });
  assert.equal(await page.locator('[data-confirm="call"]').isVisible(), true, 'A deliberate meetup destination opens its action');
  await page.evaluate(() => { fixture.failConfirm = true; });
  await page.locator('[data-confirm="call"]').click();
  await page.getByRole('button', { name: 'Try again', exact: true }).waitFor();
  await page.clock.fastForward(20001);
  assert.equal(await page.locator('[data-meetup="call"]').evaluate(card => card.open), true);
  await page.evaluate(() => { fixture.failConfirm = false; });
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await page.getByRole('button', { name: 'Check in again', exact: true }).waitFor();
  assert.equal(await page.locator('[data-meetup="call"]').evaluate(card => card.open), true);
  await page.locator('[data-history-meetup="history"] > summary').click();
  await page.locator('[data-share-prompt="history"] > summary').click();
  assert.equal(await page.locator('[data-share-form="history"] textarea').isVisible(), true);
  await page.evaluate(() => fixture.cleanup());
  assert.deepEqual(errors, []);
  console.log('PASS: compact phone cards, keyboard expansion, categories/search/likes, deep links, snapshot-only expanded-post reads, removal cancel, full approval preview/error, meetup retry/refresh and history sharing.');
} finally { await browser.close(); }
