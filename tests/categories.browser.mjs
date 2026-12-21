// Run against the local public/ server, with PLAYWRIGHT_MODULE/CHROME_PATH as needed.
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
const nav = tab => page.locator(`[data-tab="${tab}"]`).click();
async function choose(prefix, category, query = category) {
  if (await page.locator(`#${prefix}-toggle`).getAttribute('aria-expanded') === 'false') await page.locator(`#${prefix}-toggle`).click();
  await page.locator(`#${prefix}-search`).fill(query);
  await page.getByRole('checkbox', { name: category, exact: true }).check();
}
async function closePicker(prefix) { await page.locator(`#${prefix}-search`).press('Escape'); }
const visibleIds = () => page.locator('[data-open-activity]').evaluateAll(elements => elements.map(element => element.dataset.openActivity));

try {
  await page.goto(origin);
  await page.locator('#create-activity').click();
  assert.equal(await page.locator('#post-category-picker').isVisible(), true);
  assert.equal(await page.locator('#post-options').getAttribute('open'), null);
  await page.locator('#post-title').fill('Beginner tennis: looking for another pair');
  await page.locator('#post-description').fill('Me and my girlfriend are looking for tennis partners. We are beginners.');
  await page.locator('#post-city').fill('Oslo');
  await page.locator('#post-spot').fill('Public tennis courts by the park');
  await page.locator('#post-categories-toggle').click();
  await page.locator('#post-categories-search').fill('2on2');
  await page.locator('#post-categories-search').press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement.value), '2 on 2');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('[data-category-remove="2 on 2"]').count(), 1);
  assert.equal(await page.locator('#post-activity-form').count(), 1);
  await closePicker('post-categories');
  assert.equal(await page.locator('#post-categories-toggle').evaluate(element => element === document.activeElement), true);
  await page.locator('#post-categories-toggle').click();
  await page.locator('#post-categories-search').fill('not a predefined category');
  assert.equal(await page.getByText('No categories found.', { exact: true }).count(), 1);
  await page.locator('#post-categories-search').press('Enter');
  assert.equal(await page.locator('#post-activity-form').count(), 1);
  await page.locator('[data-category-search-clear]').click();
  await page.locator('#post-categories-search').press('Enter');
  assert.equal(await page.locator('#post-activity-form').count(), 1);
  await page.locator('#post-title').click();
  assert.equal(await page.locator('#post-categories-toggle').getAttribute('aria-expanded'), 'false');
  for (const category of ['Tennis', 'Beginner', 'Physical activity', 'Fun', 'Movement', 'Free']) await choose('post-categories', category);
  await closePicker('post-categories');
  assert.equal(await page.locator('[data-category-remove]').count(), 7);
  await page.locator('#post-options > summary').click();
  await page.locator('#post-max').fill('4');
  await page.locator('#post-submit-btn').click();
  await page.locator('#upcoming-meetups').waitFor();
  const activity = await page.evaluate(async () => {
    const { store } = await import('/js/store.js');
    return (await store.listActivities()).find(item => item.title === 'Beginner tennis: looking for another pair');
  });
  assert.deepEqual(new Set(activity.categories), new Set(['2 on 2', 'Tennis', 'Beginner', 'Physical activity', 'Fun', 'Movement', 'Free']));
  assert.equal(activity.is_phone_call, false);
  assert.equal(activity.max_people, 4);
  console.log('PASS: create a multi-category tennis activity; aliases, keyboard selection, Escape/outside close and no accidental Enter submit.');

  await page.evaluate(async activity => {
    const { store } = await import('/js/store.js');
    for (const [id, categories, title] of [
      ['tennis-fee', ['Tennis', 'Beginner', 'Fee'], 'Beginner tennis lesson'],
      ['tennis-advanced', ['Tennis', 'Advanced', 'Free'], 'Advanced tennis practice'],
    ]) store.impl.state.activities.push({ ...activity, id, categories, category: 'Tennis', title, creator_id: 'demo-host-test' });
    store.impl.save();
  }, activity);
  await nav('explore');
  await choose('explore-categories', 'Tennis');
  assert.deepEqual(new Set(await visibleIds()), new Set([activity.id, 'tennis-fee', 'tennis-advanced']));
  await choose('explore-categories', 'Beginner');
  assert.deepEqual(new Set(await visibleIds()), new Set([activity.id, 'tennis-fee']));
  await choose('explore-categories', 'Free');
  assert.deepEqual(await visibleIds(), [activity.id]);
  assert.equal(await page.locator('[data-day="ALL"] .day-count').innerText(), '1');
  await closePicker('explore-categories');
  await page.locator('[data-day]').filter({ hasText: 'Tomorrow' }).click();
  assert.deepEqual(await visibleIds(), []);
  await page.locator('#btn-show-all-days').click();
  assert.deepEqual(await visibleIds(), [activity.id]);
  await page.locator('#explore-search-input').fill('park');
  assert.deepEqual(await visibleIds(), [activity.id]);
  await page.locator('#explore-search-input').fill('missing place');
  assert.deepEqual(await visibleIds(), []);
  await page.locator('#explore-search-clear').click();
  await choose('explore-categories', 'Fee');
  assert.deepEqual(await visibleIds(), []);
  await closePicker('explore-categories');
  assert.equal(await page.locator('#btn-clear-category-filters').isVisible(), true);
  await page.locator('#btn-clear-category-filters').click();
  assert.equal(await page.locator('[data-category-remove]').count(), 0);
  assert.ok((await visibleIds()).length > 3);
  await choose('explore-categories', 'Tennis');
  await choose('explore-categories', 'Beginner');
  await closePicker('explore-categories');
  await page.locator('[data-category-remove="Beginner"]').click();
  assert.equal((await visibleIds()).length, 3);
  await page.locator('[data-category-clear]').click();
  console.log('PASS: filters require all selected categories, combine with text and day counts, and clear/remove recover empty results.');

  await page.locator('.activity-booking-card').filter({ has: page.locator(`[data-open-activity="${activity.id}"]`) }).locator(':scope > summary').click();
  await page.locator(`[data-open-activity="${activity.id}"]`).click();
  await page.locator('#comments-activity summary').click();
  await page.locator('#comments-edit-activity').click();
  assert.deepEqual(new Set(await page.locator('[data-category-remove]').evaluateAll(elements => elements.map(element => element.dataset.categoryRemove))), new Set(activity.categories));
  await page.locator('[data-category-remove="Movement"]').click();
  await choose('post-categories', 'Pair');
  await closePicker('post-categories');
  await page.locator('#post-submit-btn').click();
  await page.locator('#comment-body').waitFor();
  const edited = await page.evaluate(async id => {
    const { store } = await import('/js/store.js');
    return (await store.listActivities()).find(item => item.id === id);
  }, activity.id);
  assert.equal(edited.categories.includes('Movement'), false);
  assert.equal(edited.categories.includes('Pair'), true);
  assert.equal(edited.categories.includes('2 on 2'), true);
  assert.equal(edited.description, activity.description);
  console.log('PASS: edit prefills all category pills and saves additions/removals without losing activity text.');

  await nav('explore');
  await choose('explore-categories', 'Tennis');
  await choose('explore-categories', 'Beginner');
  await choose('explore-categories', 'Free');
  await closePicker('explore-categories');
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `Activity pills overflow at ${width}`);
    await page.locator('#explore-categories-toggle').click();
    await page.locator('#explore-categories-search').fill('');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `Dropdown overflow at ${width}`);
    assert.ok(await page.locator('.category-options').evaluate(element => element.scrollHeight > element.clientHeight), 'Broad list must scroll within the dropdown');
    await closePicker('explore-categories');
  }
  if (process.env.SCREENSHOT_PATH) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.fastForward(4000);
    await page.screenshot({ path: process.env.SCREENSHOT_PATH, fullPage: true });
  }
  await nav('feed');
  await nav('explore');
  assert.equal(await page.locator('[data-category-remove]').count(), 3);
  assert.deepEqual(await visibleIds(), [activity.id]);
  await page.locator('.activity-booking-card').filter({ has: page.locator(`[data-open-activity="${activity.id}"]`) }).locator(':scope > summary').click();
  await page.locator(`[data-open-activity="${activity.id}"]`).click();
  await page.locator('#comments-activity summary').click();
  await page.locator('#comments-edit-activity').click();
  for (const category of ['Movement', 'Social', 'Outdoors', 'Group activity', 'Active']) await choose('post-categories', category);
  assert.equal(await page.locator('[data-category-remove]').count(), 12);
  await page.locator('#post-categories-search').fill('Fee');
  assert.equal(await page.getByRole('checkbox', { name: 'Fee', exact: true }).isEnabled(), false);
  await closePicker('post-categories');
  await page.locator('#post-options > summary').click();
  await page.locator('#post-phone-toggle').click();
  assert.equal(await page.locator('#post-phone-toggle').isChecked(), false);
  await page.locator('[data-category-remove="Active"]').click();
  await page.locator('#post-phone-toggle').check();
  await page.locator('#post-categories-toggle').click();
  await page.locator('#post-categories-search').fill('Fee');
  assert.equal(await page.getByRole('checkbox', { name: 'Fee', exact: true }).isEnabled(), false);
  await closePicker('post-categories');
  await page.locator('#post-phone-toggle').uncheck();
  await choose('post-categories', 'Active');
  await closePicker('post-categories');
  await page.locator('#post-submit-btn').click();
  await page.locator('#comment-body').waitFor();
  const twelve = await page.evaluate(async id => {
    const { store } = await import('/js/store.js');
    return (await store.listActivities()).find(item => item.id === id);
  }, activity.id);
  assert.equal(twelve.categories.length, 12);
  assert.equal(twelve.is_phone_call, false);
  await page.locator('#comments-activity summary').click();
  await page.locator('#comments-edit-activity').click();
  assert.equal(await page.locator('[data-category-remove]').count(), 12);
  assert.deepEqual(errors, []);
  console.log('PASS: filters persist across tabs, mobile layouts at 320/390/430px stay within screen, and no runtime errors.');
  console.log('PASS: twelve pills persist through save/reopen; extra choices disable at the limit and Phone Call reserves one category.');
} finally { await browser.close(); }
