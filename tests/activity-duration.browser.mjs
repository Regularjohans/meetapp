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
const duration = () => page.locator('#post-duration');
const start = () => page.locator('#post-start');
const callCount = () => page.evaluate(() => durationFixture.calls.length);

async function assertTime(expectedStart, expectedHours, expectedMinutes, expectedEnd, nextDay = false) {
  assert.equal(await start().inputValue(), expectedStart);
  assert.equal(await duration().inputValue(), `${expectedHours}:${String(expectedMinutes).padStart(2, '0')}`);
  assert.equal(await page.locator('#post-end').inputValue(), expectedEnd);
  if (expectedEnd) assert.equal(await page.locator('#post-end-label').innerText(), `Ends at ${expectedEnd}${nextDay ? ' (next day)' : ''}`);
}

async function assertMobileLayout(mode) {
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${mode} form overflows at ${width}px`);
    for (const selector of ['#post-start', '#post-duration']) {
      await page.locator(selector).scrollIntoViewIfNeeded();
      const rect = await page.locator(selector).boundingBox();
      assert.ok(rect && rect.width > 0 && rect.x >= 0 && rect.x + rect.width <= width + 1, `${selector} is clipped at ${width}px in ${mode}`);
    }
    const h = await start().boundingBox();
    const m = await duration().boundingBox();
    assert.ok(h.x + h.width <= m.x + 1 || m.x + m.width <= h.x + 1 || h.y + h.height <= m.y + 1 || m.y + m.height <= h.y + 1, `Time and duration controls overlap at ${width}px`);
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
  await duration().waitFor();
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
  assert.equal(await start().getAttribute('type'), 'text');
  assert.equal(await start().getAttribute('inputmode'), 'numeric');
  assert.equal(await duration().getAttribute('type'), 'text');
  assert.equal(await duration().getAttribute('inputmode'), 'numeric');
  assert.equal(await page.locator('.post-time-entry').count(), 2);
  assert.equal(await page.locator('.post-time-toggle, .time-wheel-pair').count(), 0);
  await assertTime('18:00', 1, 0, '19:00');
  await page.locator('#post-title').fill('Independent meetup clock fixture');
  await page.locator('#post-description').fill('Keep this text while choosing the meetup time.');
  await page.locator('#post-city').fill('Oslo');
  await page.locator('#post-spot').fill('Public park entrance');
  await page.locator('#post-date').fill('2026-12-21');
  await assertMobileLayout('create');

  await start().fill('17:38');
  await duration().fill('1:47');
  await assertTime('17:38', 1, 47, '19:25');
  await duration().fill('2:47');
  await assertTime('17:38', 2, 47, '20:25');
  await start().fill('18:07');
  await assertTime('18:07', 2, 47, '20:54');
  await duration().fill('2:59');
  await assertTime('18:07', 2, 59, '21:06');
  console.log('PASS: meetup time and typed duration change independently with correct minute carry.');

  await duration().fill('0:00');
  await assertInvalid('18:07', 0, 0);
  await start().fill('23:30');
  await duration().fill('0:30');
  await assertTime('23:30', 0, 30, '00:00', true);
  assert.equal(await page.locator('#post-activity-form').evaluate(form => form.checkValidity()), true);
  await duration().fill('0:45');
  await assertTime('23:30', 0, 45, '00:15', true);
  assert.equal(await page.locator('#post-activity-form').evaluate(form => form.checkValidity()), true);
  await start().fill('00:00');
  await duration().fill('23:59');
  await assertTime('00:00', 23, 59, '23:59');
  assert.equal(await page.locator('#post-activity-form').evaluate(form => form.checkValidity()), true);
  console.log('PASS: zero duration is blocked; midnight and overnight endings wrap cleanly to the next day.');

  await start().fill('16:48');
  await duration().fill('1:37');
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
  await duration().fill('0:00');
  await assertInvalid('10:58', 0, 0);
  await start().fill('23:59');
  await duration().fill('0:01');
  await assertTime('23:59', 0, 1, '00:00', true);
  assert.equal(await page.locator('#post-activity-form').evaluate(form => form.checkValidity()), true);
  await start().fill('23:30');
  await duration().fill('1:30');
  await assertTime('23:30', 1, 30, '01:00', true);
  await page.locator('#post-submit-btn').click();
  await page.locator('#comment-body').waitFor();
  const overnight = await savedActivity(created.id);
  assert.equal(overnight.start_time, '23:30:00');
  assert.equal(overnight.end_time, '01:00:00');
  await openEdit(created.id);
  await assertTime('23:30', 1, 30, '01:00', true);
  await start().fill('10:58');
  await duration().fill('0:47');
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
