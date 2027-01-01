import test from 'node:test';
import assert from 'node:assert/strict';
import { postActivityCategories, postGroupCapacity, postGroupSizeValue, renderPost } from '../public/js/ui/post.js';
import { HELP_REQUEST_TAG } from '../public/js/activity-intent.js';
import { UNLIMITED_GROUP_SIZE } from '../public/js/activity-order.js';
import { store } from '../public/js/store.js';

test('helper count excludes the requester and preserves every supported total capacity', () => {
  for (let capacity = 2; capacity <= 12; capacity++) {
    const people = postGroupSizeValue(capacity, false);
    const helpers = postGroupSizeValue(capacity, true);
    assert.equal(people, capacity);
    assert.equal(helpers, capacity - 1);
    assert.equal(postGroupCapacity(people, true, false), capacity);
    assert.equal(postGroupCapacity(helpers, true, true), capacity);
    assert.equal(postGroupSizeValue(postGroupCapacity(helpers, true, true), false), people);
  }
});

test('finite counts reject invalid values for the selected mode', () => {
  for (const value of ['', 0, -1, 1.5, 12, Infinity, 'no']) {
    assert.throws(() => postGroupCapacity(value, true, true), /1 and 11 helpers/);
  }
  for (const value of ['', 0, 1, 2.5, 13, Infinity, 'no']) {
    assert.throws(() => postGroupCapacity(value, true, false), /2 and 12 people/);
  }
});

test('unlimited capacity stays unchanged in either mode and ignores the hidden finite input', () => {
  for (const requested of [false, true]) {
    assert.equal(postGroupCapacity('', false, requested), UNLIMITED_GROUP_SIZE);
    assert.equal(postGroupCapacity(3, false, requested), UNLIMITED_GROUP_SIZE);
    assert.equal(postGroupSizeValue(UNLIMITED_GROUP_SIZE, requested), UNLIMITED_GROUP_SIZE);
  }
});

test('request categories reserve one slot, remove the marker when turned off, and preserve custom casing', () => {
  const original = ['Moving help', 'My custom category', 'looking FOR help'];
  const requested = postActivityCategories(original, true);
  assert.equal(requested.filter(category => category.toLowerCase() === HELP_REQUEST_TAG.toLowerCase()).length, 1);
  assert.ok(requested.includes(HELP_REQUEST_TAG));
  assert.ok(requested.includes('My custom category'));
  assert.deepEqual(postActivityCategories(original, false), ['Moving help', 'My custom category']);
  assert.deepEqual(original, ['Moving help', 'My custom category', 'looking FOR help']);
  assert.deepEqual(postActivityCategories([], false), ['Other']);
});

test('twelve ordinary categories fit but a request requires at most eleven visible categories', () => {
  const categories = Array.from({ length: 12 }, (_, index) => `Test category ${index + 1}`);
  assert.equal(postActivityCategories(categories, false).length, 12);
  assert.equal(postActivityCategories(categories.slice(0, 11), true).length, 12);
  assert.throws(() => postActivityCategories(categories, true), /up to 11 categories/);
  assert.equal(categories.length, 12, 'validation must not silently drop a selected category');
});

// Capture the real initial template before DOM binding. Store methods are mocked;
// this exercises create/edit/prefill rendering without live auth or a browser.
async function initialTemplate(t, params = {}, existing = null) {
  t.mock.method(store, 'getSessionUser', async () => ({ id: 'test-requester' }));
  t.mock.method(store, 'getProfile', async () => ({ home_city: 'Oslo' }));
  t.mock.method(store, 'listActivities', async () => existing ? [existing] : []);
  t.mock.method(store, 'isDemoMode', () => true);
  const stopAfterTemplate = new Error('Template captured before DOM binding');
  const container = {
    innerHTML: '',
    querySelector() { throw stopAfterTemplate; },
  };
  await assert.rejects(renderPost(container, { params, navigate() {} }), error => error === stopAfterTemplate);
  return container.innerHTML;
}

test('choosing a help category reveals an unchecked choice and keeps ordinary creation as the default', async t => {
  const html = await initialTemplate(t, { prefillCategories: ['Moving help'], prefillMaxPeople: 4 });
  assert.match(html, /id="post-help-choice" class="help-request-choice"/);
  assert.match(html, /id="post-looking-for-help"\s+aria-describedby=/);
  assert.match(html, /id="post-heading">What’s the plan\?/);
  assert.match(html, /id="post-max"[^>]*min="2" max="12" value="4"/);
  assert.match(html, />Post activity<\/button>/);
});

test('ordinary activities do not show the request choice', async t => {
  const html = await initialTemplate(t, { prefillCategories: ['Board games'] });
  assert.match(html, /id="post-help-choice" class="help-request-choice hidden"/);
  assert.match(html, /id="post-heading">What’s the plan\?/);
});

test('editing an existing request restores intent, helper count and request labels', async t => {
  const html = await initialTemplate(t, { activityId: 'request-1' }, {
    id: 'request-1', creator_id: 'test-requester', title: 'Help carry a table',
    categories: ['Moving help', 'looking FOR help'], max_people: 3,
    activity_date: '2027-02-01', start_time: '14:00', end_time: '15:00',
  });
  assert.match(html, /id="post-heading">Edit request/);
  assert.match(html, /id="post-looking-for-help" checked/);
  assert.match(html, /id="post-max"[^>]*min="1" max="11" value="2"/);
  assert.match(html, />Helpers needed \(1–11\)</);
  assert.match(html, />Save request<\/button>/);
});

test('Run it again keeps request intent and the maximum eleven helpers', async t => {
  const html = await initialTemplate(t, {
    isHostAgain: true, prefillCategories: ['Moving help', HELP_REQUEST_TAG], prefillMaxPeople: 12,
  });
  assert.match(html, /host-again-banner/);
  assert.match(html, /id="post-heading">Looking for help/);
  assert.match(html, /id="post-looking-for-help" checked/);
  assert.match(html, /id="post-max"[^>]*min="1" max="11" value="11"/);
  assert.match(html, />Post request<\/button>/);
});

test('a historical explicit request remains visible even if its category is no longer eligible', async t => {
  const html = await initialTemplate(t, { prefillCategories: ['Historical custom task', HELP_REQUEST_TAG] });
  assert.match(html, /id="post-help-choice" class="help-request-choice"/);
  assert.match(html, /id="post-looking-for-help" checked/);
  assert.match(html, /id="post-heading">Looking for help/);
});
