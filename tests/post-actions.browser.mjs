// Isolated post fixtures: no real accounts, publication, comments, or outbound requests.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:3010';
await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
await context.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='';export const SUPABASE_ANON_KEY='';export const isLiveConfigured=()=>false;" }));
await context.route('**/post-actions-test', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><main id="app-view" class="app-view"></main><div id="modal-root"></div>' }));
const page = await context.newPage(), errors = [];
page.on('pageerror', error => errors.push(error.message));
const own = () => page.locator('[data-post-id="own"]');
try {
  await page.goto(`${origin}/post-actions-test`);
  await page.evaluate(async () => {
    const { store } = await import('/js/store.js');
    const { renderFeed } = await import('/js/ui/feed.js');
    const base = { activity_title: 'A walk by the river', category: 'Walk', city: 'Oslo', activity_date: '2026-12-21', reflection: 'Good company and a lovely sunset.', participant_ids: ['me', 'julie'], participant_names: [], approved_by: ['me', 'julie'], declined_by: [], content_revision: 'revision-one', is_published: true };
    const f = window.fixture = { user: { id: 'me' }, calls: [], posts: [{ ...base, id: 'own', author_id: 'me' }, { ...base, id: 'other', author_id: 'julie' }], comments: [{ id: 'c1', post_id: 'own', author_id: 'julie', display_name: 'Julie', body: 'Lovely evening! <img src=x onerror=alert(1)>', created_at: '2026-12-21T18:00:00Z' }] };
    store.isDemoMode = () => false;
    store.getSessionUser = async () => f.user;
    store.listNotifications = async () => [];
    store.listPublicMoments = async () => structuredClone(f.posts);
    store.updatePublicMoment = async (id, payload, revision) => {
      f.calls.push(['edit', id, payload, revision]);
      if (f.failEdit) throw new Error('Offline. Try again.');
      const post = f.posts.find(row => row.id === id);
      if (revision !== post.content_revision) throw Object.assign(new Error('Changed.'), { code: '40001' });
      if (post.reflection !== payload.reflection) Object.assign(post, { reflection: payload.reflection, is_published: false, approved_by: ['me'], content_revision: 'revision-two' });
      return structuredClone(post);
    };
    store.listPostComments = async (id, options) => {
      f.calls.push(['comments', id, options]);
      if (f.failLoad) throw new Error('Could not load comments.');
      return structuredClone(f.comments.filter(row => row.post_id === id));
    };
    store.addPostComment = async (id, body, clientId) => {
      f.calls.push(['send', id, body, clientId]);
      if (f.hold) await new Promise(resolve => { f.resolve = resolve; });
      if (f.failSend) throw new Error('Could not send. Try again.');
      const row = { id: clientId, post_id: id, author_id: 'me', display_name: 'Johan', body, created_at: '2026-12-21T18:01:00Z' };
      if (!f.comments.some(row => row.id === clientId)) f.comments.push(row);
      return row;
    };
    store.deletePostComment = async id => { f.calls.push(['remove-comment', id]); f.comments = f.comments.filter(row => row.id !== id); };
    store.deletePublicMoment = async id => { f.calls.push(['remove-post', id]); f.posts = f.posts.filter(row => row.id !== id); return { id }; };
    f.ctx = { params: { postId: 'own' }, showToast: message => { f.toast = message; }, refreshNotifications() {},
      showModal: html => { document.querySelector('#modal-root').innerHTML = `<div class="modal-backdrop"><div class="modal-card" role="dialog">${html}</div></div>`; },
      closeModal: () => document.querySelector('#modal-root').replaceChildren(), navigate: () => f.render() };
    f.render = () => renderFeed(document.querySelector('#app-view'), f.ctx);
    await f.render();
  });
  assert.equal(await own().getByRole('button', { name: 'Comment', exact: true }).isVisible(), true);
  assert.equal(await own().getByRole('button', { name: 'Edit', exact: true }).isVisible(), true);
  assert.equal(await own().getByRole('button', { name: 'Delete', exact: true }).isVisible(), true);
  assert.equal(await page.locator('[data-post-id="other"] [data-edit-post], [data-post-id="other"] [data-remove-post]').count(), 0);
  assert.doesNotMatch(await page.locator('#app-view').innerText(), /Mutual-consent reflection/);
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call[0] === 'comments').length), 0);
  await own().getByRole('button', { name: 'Edit', exact: true }).focus(); await page.keyboard.press('Enter');
  assert.equal(await own().getByLabel('Your experience', { exact: true }).isVisible(), true);
  assert.equal(await own().evaluate(card => card.open), true, 'Editing must not collapse the post');
  await own().getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.evaluate(() => { fixture.failLoad = true; });
  await own().getByRole('button', { name: 'Comment', exact: true }).click();
  await own().getByRole('alert').filter({ hasText: 'Could not load comments.' }).waitFor();
  await page.evaluate(() => { fixture.failLoad = false; });
  await own().getByRole('button', { name: 'Try again', exact: true }).click();
  await own().getByText('Lovely evening! <img src=x onerror=alert(1)>', { exact: true }).waitFor();
  assert.equal(await own().locator('[data-post-comments] img').count(), 0);
  await own().getByLabel('Add a comment', { exact: true }).fill('Thank you!');
  await page.evaluate(() => { fixture.failSend = true; });
  await own().getByRole('button', { name: 'Send', exact: true }).click();
  await own().getByRole('alert').filter({ hasText: 'Could not send. Try again.' }).waitFor();
  assert.equal(await own().getByLabel('Add a comment', { exact: true }).inputValue(), 'Thank you!');
  await page.evaluate(() => { fixture.failSend = false; });
  await own().getByRole('button', { name: 'Send', exact: true }).click();
  await own().getByText('Thank you!', { exact: true }).waitFor();
  const sends = await page.evaluate(() => fixture.calls.filter(call => call[0] === 'send'));
  assert.equal(sends.length, 2); assert.equal(sends[0][3], sends[1][3]);
  assert.equal(await own().getByLabel('Add a comment', { exact: true }).inputValue(), '');
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
  if (process.env.SCREENSHOT_DIR) {
    await mkdir(process.env.SCREENSHOT_DIR, { recursive: true });
    await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/post-actions-and-comments.png`, fullPage: true });
  }
  await own().locator('[data-comment-id="c1"] summary').click();
  await own().locator('[data-comment-report="c1"]').click();
  await page.getByRole('dialog').getByLabel('Report comment', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  const sentRow = own().locator(`[data-comment-id="${sends[0][3]}"]`);
  await sentRow.locator('summary').click(); await sentRow.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove', exact: true }).click();
  await sentRow.waitFor({ state: 'detached' });
  console.log('PASS: visible Comment/Edit/Delete, author-only controls, keyboard access, lazy loading, escaped comments, draft/retry ID, moderation, own comment removal and mobile layout.');

  await own().getByRole('button', { name: 'Edit', exact: true }).click();
  await own().getByLabel('Your experience', { exact: true }).fill('A revised experience.');
  await own().getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call[0] === 'edit').length), 0);
  await own().getByRole('button', { name: 'Edit', exact: true }).click();
  await own().getByLabel('Your experience', { exact: true }).fill('A revised experience.');
  await page.evaluate(() => { fixture.failEdit = true; });
  await own().getByRole('button', { name: 'Send for approval', exact: true }).click();
  await own().getByRole('alert').filter({ hasText: 'Offline. Try again.' }).waitFor();
  assert.equal(await own().getByLabel('Your experience', { exact: true }).inputValue(), 'A revised experience.');
  await page.evaluate(() => { fixture.failEdit = false; });
  await own().getByRole('button', { name: 'Send for approval', exact: true }).click();
  await page.locator('#pending-posts [data-post-id="own"]').waitFor();
  assert.equal(await page.locator('#published-posts [data-post-id="own"]').count(), 0);
  assert.equal(await own().getByRole('button', { name: 'Comment', exact: true }).count(), 0);
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call[0] === 'edit').at(-1)[3]), 'revision-one');
  await own().getByRole('button', { name: 'Delete', exact: true }).click();
  await page.locator('[data-remove-confirm]').click();
  await own().waitFor({ state: 'detached' });
  assert.equal(await page.locator('#pending-posts').count(), 0);
  console.log('PASS: edit cancel/failure preserves text, saved edit moves to private approvals with its revision, and author can delete it while pending.');

  await page.evaluate(async () => { fixture.posts[0].id = 'own'; fixture.posts[0].author_id = 'me'; await fixture.render(); });
  await own().getByRole('button', { name: 'Comment', exact: true }).click();
  await own().getByText('Lovely evening! <img src=x onerror=alert(1)>', { exact: true }).waitFor();
  await own().getByLabel('Add a comment', { exact: true }).fill('Late reply');
  await page.evaluate(() => { fixture.hold = true; });
  await own().getByRole('button', { name: 'Send', exact: true }).click();
  await page.waitForFunction(() => Boolean(fixture.resolve));
  await page.evaluate(() => { document.querySelector('#app-view').innerHTML = '<h1>Activities</h1>'; fixture.resolve(); });
  await page.waitForTimeout(30);
  assert.equal(await page.locator('#app-view').innerText(), 'Activities');
  await page.evaluate(async () => { fixture.user = null; await fixture.render(); });
  assert.equal(await page.locator('[data-post-comment], [data-edit-post], [data-remove-post]').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS: late comment response cannot replace navigation, and signed-out visitors get no comment or author actions.');
} finally { await browser.close(); }
