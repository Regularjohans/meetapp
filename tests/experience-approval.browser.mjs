// Isolated fixtures: no live account, GPS or server writes.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:3010';
await context.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='';export const SUPABASE_ANON_KEY='';export const isLiveConfigured=()=>false;" }));
await context.route('**/approval-preview-test', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><div class="app-shell"><main id="app-view" class="app-view"></main></div>' }));
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const calls = kind => page.evaluate(kind => fixture.calls.filter(call => call[0] === kind), kind);
const preview = () => page.locator('#pending-posts [data-post-id="proposal"]');
try {
  await page.goto(`${origin}/approval-preview-test`);
  await page.evaluate(async () => {
    const { store } = await import('/js/store.js');
    const { renderFeed } = await import('/js/ui/feed.js');
    const { renderActive, cleanupActiveResources } = await import('/js/ui/active.js');
    const f = window.fixture = { calls: [], user: 'julie', failSave: false, futureNotice: true, hidden: false };
    f.revision = letter => `00000000-0000-0000-0000-00000000000${letter}`;
    f.post = { id: 'proposal', activity_id: 'walk', author_id: 'johan', author_name: 'Johan', activity_title: 'An evening walk', category: 'Walk', city: 'Oslo', activity_date: '2026-12-20', participant_ids: ['johan', 'julie', 'sam'], participant_names: ['Johan', 'Julie', 'Sam'], approved_by: ['johan'], declined_by: [], content_revision: f.revision('a'), reflection: 'A walk by the river.\nGood company and a lovely sunset. <script>not executable</script>', is_published: false, created_at: '2026-12-20T18:00:00Z' };
    f.posts = [f.post];
    f.notices = [{ id: 'request-a', activity_id: 'walk', post_id: 'proposal', kind: 'post_approval_requested', event_id: f.post.content_revision, created_at: '2026-12-20T18:00:00.000001Z', read_at: null }];
    f.activity = { id: 'walk', creator_id: 'johan', title: 'An evening walk', category: 'Walk', city: 'Oslo', meeting_spot: 'Park entrance', activity_date: '2099-01-02', start_time: '18:00', end_time: '19:00', status: 'active', my_participation: { status: 'checked_in', checked_in_at: '2026-12-20T17:00:00Z', met_confirmed_at: '2026-12-20T17:00:00Z' }, participants: [{ user_id: 'johan', display_name: 'Johan', status: 'checked_in', met_confirmed_at: '2026-12-20T17:00:00Z' }, { user_id: 'julie', display_name: 'Julie', status: 'checked_in', met_confirmed_at: '2026-12-20T17:00:00Z' }] };
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => f.hidden });
    store.isDemoMode = () => false;
    store.getSessionUser = async () => ({ id: f.user });
    store.listActivities = async () => [structuredClone(f.activity)];
    store.listNotifications = async () => structuredClone(f.notices);
    store.listPublicMoments = async () => {
      if (f.futureNotice) {
        f.futureNotice = false;
        f.notices.push({ ...f.notices[0], id: 'request-next', event_id: f.revision('b'), created_at: '2026-12-20T18:00:00.000002Z', read_at: null });
      }
      return structuredClone(f.posts);
    };
    store.markPostApprovalRequestsRead = async (id, cutoff) => {
      f.calls.push(['read-approval', id, cutoff]);
      f.notices.filter(n => n.kind === 'post_approval_requested' && n.post_id === id && n.created_at <= cutoff).forEach(n => { n.read_at = cutoff; });
    };
    store.markPostNotificationsRead = async (...args) => f.calls.push(['read-public', ...args]);
    const checkRevision = revision => {
      if (revision !== f.post.content_revision) throw Object.assign(new Error('The post changed.'), { code: '40001' });
      if (f.failSave) throw new Error('Offline. Try again.');
    };
    store.approvePublicMoment = async (id, revision) => {
      f.calls.push(['approve', id, revision]); checkRevision(revision);
      if (!f.post.approved_by.includes(f.user)) f.post.approved_by.push(f.user);
      f.post.is_published = f.post.participant_ids.every(id => f.post.approved_by.includes(id)) && !f.post.declined_by.length;
      return structuredClone(f.post);
    };
    store.declinePublicMoment = async (id, revision) => {
      f.calls.push(['decline', id, revision]); checkRevision(revision);
      f.post.declined_by = [f.user]; f.post.is_published = false;
      return structuredClone(f.post);
    };
    store.updatePublicMoment = async (id, payload, revision) => {
      f.calls.push(['edit', id, payload, revision]); checkRevision(revision);
      Object.assign(f.post, { reflection: payload.reflection, content_revision: f.revision('d'), approved_by: ['johan'], declined_by: [], is_published: false });
      return structuredClone(f.post);
    };
    store.completeActivity = async id => { f.calls.push(['complete', id]); f.activity.status = 'completed'; };
    store.createPublicMoment = async (id, payload) => {
      f.calls.push(['create', id, payload]); if (f.failSave) throw new Error('Offline. Try again.');
      f.post = { ...f.post, reflection: payload.reflection, content_revision: f.revision('e'), approved_by: ['johan'], declined_by: [], is_published: false };
      f.posts = [f.post]; return structuredClone(f.post);
    };
    f.ctx = { params: { postId: 'proposal' }, showToast: (...args) => f.calls.push(['toast', ...args]), refreshNotifications() {}, navigate: async (route, params) => { f.calls.push(['navigate', route, params]); if (route === 'feed') await f.render(params); } };
    f.render = async (params = { postId: 'proposal' }) => { cleanupActiveResources(); f.ctx.params = params; await renderFeed(document.querySelector('#app-view'), f.ctx); };
    f.renderActive = () => renderActive(document.querySelector('#app-view'), f.ctx);
    f.cleanup = cleanupActiveResources;
    await f.render();
  });

  assert.equal(await page.locator('#pending-posts').getAttribute('open'), '');
  assert.match(await preview().innerText(), /Johan wants to share this experience from your activity together\. Is that OK\?/);
  assert.match(await preview().innerText(), /Good company and a lovely sunset\. <script>not executable<\/script>/);
  assert.match(await preview().innerText(), /With Johan & Julie & Sam/);
  assert.equal(await preview().locator('script').count(), 0);
  assert.equal(await preview().getByRole('button', { name: 'Approve', exact: true }).isVisible(), true);
  assert.equal(await preview().getByRole('button', { name: 'Decline', exact: true }).isVisible(), true);
  assert.equal((await calls('approve')).length, 0);
  assert.deepEqual(await calls('read-approval'), [['read-approval', 'proposal', '2026-12-20T18:00:00.000001Z']]);
  assert.deepEqual(await page.evaluate(() => fixture.notices.filter(n => !n.read_at).map(n => n.id)), ['request-next']);
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `Approval preview overflows at ${width}px`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  if (process.env.SCREENSHOT_DIR) {
    await mkdir(process.env.SCREENSHOT_DIR, { recursive: true });
    const quote = preview().locator('.moment-quote');
    const original = await quote.innerText();
    await quote.evaluate(el => { el.textContent = '“A walk by the river.\nGood company and a lovely sunset.”'; });
    await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/experience-approval-preview.png`, fullPage: true });
    await quote.evaluate((el, text) => { el.textContent = text; }, original);
  }
  console.log('PASS: focused request reveals complete escaped text, activity and author, explicit choices, mobile layout, and a snapshot-only read cutoff.');

  await page.evaluate(() => { fixture.post.content_revision = fixture.revision('b'); fixture.post.reflection = 'Updated experience that Julie has not reviewed yet.'; });
  await preview().getByRole('button', { name: 'Approve', exact: true }).click();
  await preview().getByRole('button', { name: 'Reload post', exact: true }).waitFor();
  assert.equal((await calls('approve')).at(-1)[2], '00000000-0000-0000-0000-00000000000a');
  assert.match(await preview().innerText(), /This post changed\. Reload it and review the new version/);
  assert.match(await preview().innerText(), /A walk by the river/);
  assert.equal(await preview().getByRole('button', { name: 'Approve', exact: true }).isDisabled(), true);
  assert.equal(await preview().getByRole('button', { name: 'Decline', exact: true }).isDisabled(), true);
  assert.deepEqual(await page.evaluate(() => fixture.post.approved_by), ['johan']);
  await preview().getByRole('button', { name: 'Reload post', exact: true }).click();
  await page.getByText('“Updated experience that Julie has not reviewed yet.”', { exact: true }).waitFor();
  await preview().getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByText('You approved this post. Waiting for everyone else.', { exact: true }).waitFor();
  assert.equal((await calls('approve')).at(-1)[2], '00000000-0000-0000-0000-00000000000b');
  assert.equal(await page.locator('#published-posts [data-post-id="proposal"]').count(), 0);
  assert.equal(await page.evaluate(() => fixture.post.is_published), false);
  await page.evaluate(async () => { fixture.post.approved_by.push('sam'); fixture.post.is_published = true; await fixture.render(); });
  assert.equal(await page.locator('#published-posts [data-post-id="proposal"]').count(), 1);
  console.log('PASS: stale preview cannot approve unseen text; reload binds the new revision, and publication waits for every participant.');

  await page.evaluate(async () => { Object.assign(fixture.post, { content_revision: fixture.revision('c'), is_published: false, approved_by: ['johan'], declined_by: [] }); await fixture.render(); });
  await preview().getByRole('button', { name: 'Decline', exact: true }).click();
  await page.getByText('You declined this post. It will stay private.', { exact: true }).waitFor();
  assert.equal((await calls('decline')).at(-1)[2], '00000000-0000-0000-0000-00000000000c');
  assert.equal(await preview().locator('[data-approve-moment]').count(), 0);
  await page.evaluate(async () => { fixture.user = 'johan'; await fixture.render(); });
  assert.match(await preview().innerText(), /A participant declined this post/);
  await preview().locator('[data-post-menu] > summary').click();
  await preview().getByRole('button', { name: 'Edit', exact: true }).click();
  await preview().getByLabel('Your experience', { exact: true }).fill('A revised story for everyone to review.');
  await page.evaluate(() => { fixture.failSave = true; });
  await preview().getByRole('button', { name: 'Send for approval', exact: true }).click();
  await preview().getByRole('alert').filter({ hasText: 'Offline. Try again.' }).waitFor();
  assert.equal(await preview().getByLabel('Your experience', { exact: true }).inputValue(), 'A revised story for everyone to review.');
  await page.evaluate(() => { fixture.failSave = false; });
  await preview().getByRole('button', { name: 'Send for approval', exact: true }).click();
  await page.getByText('“A revised story for everyone to review.”', { exact: true }).waitFor();
  assert.match(await preview().innerText(), /Waiting for approval/);
  assert.deepEqual(await page.evaluate(() => ({ approvals: fixture.post.approved_by, declines: fixture.post.declined_by, public: fixture.post.is_published })), { approvals: ['johan'], declines: [], public: false });
  console.log('PASS: decline stays private, author can revise/resend, and a failed edit preserves its draft.');

  await page.evaluate(async () => {
    fixture.user = 'julie'; fixture.post.approved_by.push('julie'); fixture.calls = [];
    fixture.notices = [{ id: 'closed-request', kind: 'post_approval_requested', post_id: 'proposal', event_id: fixture.post.content_revision, created_at: '2026-12-20T19:00:00.000001Z', read_at: null }];
    await fixture.render({});
  });
  assert.equal(await preview().isVisible(), false);
  assert.equal((await calls('read-approval')).length, 0);
  await page.evaluate(() => { fixture.notices.push({ ...fixture.notices[0], id: 'newer-request', created_at: '2026-12-20T19:00:00.000002Z' }); });
  await page.locator('#pending-posts > summary').click();
  assert.equal((await calls('read-approval')).length, 0, 'A collapsed post summary must not read its request');
  await preview().locator(':scope > summary').click();
  await page.waitForFunction(() => fixture.calls.some(call => call[0] === 'read-approval'));
  assert.deepEqual(await calls('read-approval'), [['read-approval', 'proposal', '2026-12-20T19:00:00.000001Z']]);
  assert.deepEqual(await page.evaluate(() => fixture.notices.filter(n => !n.read_at).map(n => n.id)), ['newer-request']);
  await page.evaluate(async () => { fixture.hidden = true; fixture.calls = []; await fixture.render(); });
  assert.equal((await calls('read-approval')).length, 0);
  await page.evaluate(() => { fixture.hidden = false; });
  await page.evaluate(async () => { fixture.calls = []; fixture.notices = [{ ...fixture.notices[0], event_id: fixture.revision('f'), read_at: null }]; await fixture.render(); });
  assert.equal((await calls('read-approval')).length, 0, 'A request for a different revision must stay unread until that preview is loaded');
  console.log('PASS: collapsed/hidden previews do not read notices; opening preserves a later revision request.');

  await page.evaluate(async () => { fixture.user = 'johan'; fixture.posts = []; fixture.notices = []; fixture.ctx.params = {}; await fixture.renderActive(); });
  await page.locator('[data-meetup="walk"] > summary').click();
  await page.getByRole('button', { name: 'Complete meetup', exact: true }).click();
  await page.locator('[data-history-meetup="walk"]').waitFor();
  assert.equal(await page.locator('[data-share-prompt="walk"]').getAttribute('open'), '');
  await page.getByLabel('What did you do together?', { exact: true }).fill('We enjoyed our walk together.');
  await page.getByRole('button', { name: 'Send for approval', exact: true }).click();
  await preview().waitFor();
  assert.deepEqual((await calls('navigate')).at(-1), ['navigate', 'feed', { postId: 'proposal' }]);
  assert.match(await preview().innerText(), /We enjoyed our walk together/);
  assert.match(await preview().innerText(), /Waiting for approval/);
  assert.equal(await page.evaluate(() => fixture.post.is_published), false);
  await page.evaluate(() => fixture.cleanup());
  assert.deepEqual(errors, []);
  console.log('PASS: completing a confirmed meetup opens the experience prompt; sending opens the focused private draft without publishing it.');
} finally { await browser.close(); }
