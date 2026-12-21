// Local demo integration only: no authenticated account or public activity is used.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Oslo', serviceWorkers: 'block' });
await context.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='';export const SUPABASE_ANON_KEY='';export const isLiveConfigured=()=>false;" }));
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.clock.install({ time: new Date('2026-12-20T12:00:00+01:00') });
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:3010';
const hours = () => page.locator('#post-duration-hours');
const minutes = () => page.locator('#post-duration-minutes');
const start = () => page.locator('#post-start');
const callCount = () => page.evaluate(() => durationFixture.calls.length);

async function assertTime(expectedStart, expectedHours, expectedMinutes, expectedEnd) {
  assert.equal(await start().inputValue(), expectedStart);
  assert.equal(await hours().inputValue(), String(expectedHours));
  assert.equal(await minutes().inputValue(), String(expectedMinutes));
  assert.equal(await page.locator('#post-end').inputValue(), expectedEnd);
  if (expectedEnd) assert.equal(await page.locator('#post-end-label').innerText(), `Ends at ${expectedEnd}`);
}

async function assertMobileLayout(mode) {
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${mode} form overflows at ${width}px`);
    for (const selector of ['#post-start', '#post-duration-hours', '#post-duration-minutes']) {
      await page.locator(selector).scrollIntoViewIfNeeded();
      const rect = await page.locator(selector).boundingBox();
      assert.ok(rect && rect.width > 0 && rect.x >= 0 && rect.x + rect.width <= width + 1, `${selector} is clipped at ${width}px in ${mode}`);
    }
    const h = await hours().boundingBox();
    const m = await minutes().boundingBox();
    assert.ok(h.x + h.width <= m.x + 1 || m.x + m.width <= h.x + 1 || h.y + h.height <= m.y + 1 || m.y + m.height <= h.y + 1, `Duration controls overlap at ${width}px`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

async function assertInvalid(expectedStart, expectedHours, expectedMinutes) {
  const before = await callCount();
  await page.locator('#post-submit-btn').click();
  assert.equal(await callCount(), before, 'Invalid time reached the store');
  assert.equal(await page.locator('#post-activity-form').evaluate(form => form.checkValidity()), false);
  await assertTime(expectedStart, expectedHours, expectedMinutes, '');
}

async function openEdit(id) {
  await page.locator('[data-tab="explore"]').click();
  await page.locator('.activity-booking-card').filter({ has: page.locator(`[data-open-activity="${id}"]`) }).locator(':scope > summary').click();
  await page.locator(`[data-open-activity="${id}"]`).click();
  await page.locator('#comments-activity summary').click();
  await page.locator('#comments-edit-activity').click();
  await hours().waitFor();
}

async function savedActivity(id) {
  return page.evaluate(async id => {
    const { store } = await import('/js/store.js');
    return (await store.listActivities()).find(activity => activity.id === id);
  }, id);
}

try {
  await page.goto(origin);
  await page.evaluate(async () => {
    const { store } = await import('/js/store.js');
    const fixture = window.durationFixture = { calls: [], failCreate: false };
    const create = store.createActivity.bind(store);
    const update = store.updateActivity.bind(store);
    store.createActivity = async payload => {
      fixture.calls.push({ kind: 'create', payload: structuredClone(payload) });
      if (fixture.failCreate) throw new Error('Offline. Try again.');
      return create(payload);
    };
    store.updateActivity = async (...args) => {
      fixture.calls.push({ kind: 'update', payload: structuredClone(args[1]) });
      return update(...args);
    };
  });
  await page.locator('#create-activity').click();
  assert.equal(await page.getByLabel('Meetup time', { exact: true }).getAttribute('type'), 'time');
  assert.equal(await hours().evaluate(element => element.tagName), 'SELECT');
  assert.equal(await minutes().evaluate(element => element.tagName), 'SELECT');
  assert.deepEqual(await hours().locator('option').evaluateAll(options => options.map(option => Number(option.value))), Array.from({ length: 24 }, (_, i) => i));
  assert.deepEqual(await minutes().locator('option').evaluateAll(options => options.map(option => Number(option.value))), Array.from({ length: 60 }, (_, i) => i));
  await assertTime('18:00', 1, 0, '19:00');
  await page.locator('#post-title').fill('Independent meetup clock fixture');
  await page.locator('#post-description').fill('Keep this text while choosing the meetup time.');
  await page.locator('#post-city').fill('Oslo');
  await page.locator('#post-spot').fill('Public park entrance');
  await page.locator('#post-date').fill('2026-12-21');
  await assertMobileLayout('create');

  await start().fill('17:38');
  await minutes().selectOption('47');
  await assertTime('17:38', 1, 47, '19:25');
  await hours().selectOption('2');
  await assertTime('17:38', 2, 47, '20:25');
  await start().fill('18:07');
  await assertTime('18:07', 2, 47, '20:54');
  await minutes().selectOption('59');
  await assertTime('18:07', 2, 59, '21:06');
  console.log('PASS: meetup time, duration hours and duration minutes change independently with correct minute carry.');

  await hours().selectOption('0');
  await minutes().selectOption('0');
  await assertInvalid('18:07', 0, 0);
  await start().fill('23:30');
  await minutes().selectOption('30');
  await assertInvalid('23:30', 0, 30);
  await minutes().selectOption('45');
  await assertInvalid('23:30', 0, 45);
  await start().fill('00:00');
  await hours().selectOption('23');
  await minutes().selectOption('59');
  await assertTime('00:00', 23, 59, '23:59');
  assert.equal(await page.locator('#post-activity-form').evaluate(form => form.checkValidity()), true);
  console.log('PASS: zero, midnight and overnight endings are blocked; the 23-hour 59-minute limit stays valid.');

  await start().fill('16:48');
  await hours().selectOption('1');
  await minutes().selectOption('37');
  await page.evaluate(() => { durationFixture.failCreate = true; });
  await page.locator('#post-submit-btn').click();
  assert.equal(await page.locator('#post-error-message').innerText(), 'Offline. Try again.');
  await assertTime('16:48', 1, 37, '18:25');
  assert.equal(await page.locator('#post-title').inputValue(), 'Independent meetup clock fixture');
  assert.equal(await page.locator('#post-description').inputValue(), 'Keep this text while choosing the meetup time.');
  assert.equal(await page.locator('#post-spot').inputValue(), 'Public park entrance');
  assert.equal(await page.locator('#post-submit-btn').isEnabled(), true);
  await page.evaluate(() => { durationFixture.failCreate = false; });
  await page.locator('#post-submit-btn').click();
  await page.locator('#upcoming-meetups').waitFor();
  const created = await page.evaluate(async () => {
    const { store } = await import('/js/store.js');
    return (await store.listActivities()).find(activity => activity.title === 'Independent meetup clock fixture');
  });
  assert.equal(created.start_time, '16:48:00');
  assert.equal(created.end_time, '18:25:00');
  console.log('PASS: failed create retains the full draft and retry persists the exact 97-minute duration.');

  await openEdit(created.id);
  await assertTime('16:48', 1, 37, '18:25');
  await assertMobileLayout('edit');
  await start().fill('10:58');
  await assertTime('10:58', 1, 37, '12:35');
  await page.locator('#post-submit-btn').click();
  await page.locator('#comment-body').waitFor();
  const moved = await savedActivity(created.id);
  assert.equal(moved.start_time, '10:58:00');
  assert.equal(moved.end_time, '12:35:00');
  assert.equal(moved.description, created.description);
  assert.equal(moved.meeting_spot, created.meeting_spot);

  await openEdit(created.id);
  await assertTime('10:58', 1, 37, '12:35');
  await hours().selectOption('0');
  await minutes().selectOption('0');
  await assertInvalid('10:58', 0, 0);
  await start().fill('23:59');
  await minutes().selectOption('1');
  await assertInvalid('23:59', 0, 1);
  await start().fill('10:58');
  await minutes().selectOption('47');
  await assertTime('10:58', 0, 47, '11:45');
  await page.locator('#post-submit-btn').click();
  await page.locator('#comment-body').waitFor();
  const shortened = await savedActivity(created.id);
  assert.equal(shortened.start_time, '10:58:00');
  assert.equal(shortened.end_time, '11:45:00');
  await openEdit(created.id);
  await assertTime('10:58', 0, 47, '11:45');
  assert.equal(shortened.description, created.description);
  assert.equal(shortened.meeting_spot, created.meeting_spot);
  assert.deepEqual(errors, []);
  console.log('PASS: edit reopens precise duration; changing the start or duration saves independently without losing other details.');
  console.log('PASS: create and edit controls fit at 320/390/430px with no overlap or browser runtime errors.');
} finally { await browser.close(); }
