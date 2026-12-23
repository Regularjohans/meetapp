import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORY_GROUPS, CATEGORIES, MAX_ACTIVITY_CATEGORIES } from '../public/js/constants.js';
import { getActivityCategories, getCategoryTone, matchesActivityCategories, searchCategories } from '../public/js/categories.js';
import { activityChanges, normalizeActivity, normalizeNewActivity } from '../public/js/activity-data.js';
import { DemoStore } from '../public/js/demo-store.js';
import { LiveStore } from '../public/js/live-store.js';

const legacy = ['Walk', 'Phone Call', 'Sport', 'Music', 'Humane Help', 'Drink / Coffee', 'Other'];
const details = { title: 'Tennis this afternoon', description: 'Bring a racket', city: 'Oslo', meeting_spot: 'Park courts',
  activity_date: '2027-02-03', start_time: '15:00', end_time: '16:00', max_people: 4, is_phone_call: false };
afterEach(() => { delete globalThis.localStorage; });
async function demo() {
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  const store = new DemoStore(); await store.init(); return store;
}

test('taxonomy has five groups, preserves legacy canonical order, and contains the requested everyday tags', () => {
  assert.deepEqual(CATEGORY_GROUPS.map(group => group.label), ['Activity', 'People', 'Level', 'Cost', 'Vibe']);
  assert.equal(CATEGORIES.length, 131); assert.equal(new Set(CATEGORIES).size, CATEGORIES.length);
  assert.deepEqual(CATEGORIES.slice(0, 7), legacy); assert.equal(MAX_ACTIVITY_CATEGORIES, 12);
  for (const value of ['Food', 'Companion', 'Physical activity', 'Workout', 'Running', 'Group activity', 'One on one', 'Pair', '2 on 2', 'Free', 'Fee', 'Beginner', 'Fun', 'Movement', 'Tennis', 'Talking', 'Hanging out', 'Sauna', 'Chess', 'Thrifting', 'Book club', 'Meditation', 'Horseback riding', 'Horse care', 'Pet sitting', 'Animals / Pets', 'Urgent help', 'Quick favor']) {
    assert.ok(CATEGORIES.includes(value), `Missing ${value}`);
  }
  assert.ok(searchCategories('chat').includes('Talking'));
  assert.ok(searchCategories('badstue').includes('Sauna'));
  assert.ok(searchCategories('watch my dog').includes('Pet sitting'));
  assert.ok(searchCategories('emergency').includes('Urgent help'));
  assert.ok(searchCategories('horses').includes('Horseback riding'));
  assert.ok(searchCategories('horses').includes('Horse care'));
  assert.equal(getCategoryTone('Walk'), 'green');
  assert.equal(getCategoryTone('Drink / Coffee'), 'amber');
  assert.equal(getCategoryTone('Talking'), 'blue');
  assert.equal(getCategoryTone('Study'), 'plum');
  assert.equal(getCategoryTone('Dog walk'), 'brown');
  assert.equal(getCategoryTone('Horseback riding'), 'brown');
  assert.equal(getCategoryTone('Urgent help'), 'coral');
  assert.equal(getCategoryTone('Humane Help'), 'coral');
  assert.equal(getCategoryTone('Free'), 'stone');
});

test('legacy category rows and multi-category rows read in stable canonical order without unknown values', () => {
  for (const category of legacy) assert.deepEqual(getActivityCategories({ category }), [category]);
  assert.deepEqual(getActivityCategories({ category: 'Tennis', categories: ['Free', 'Tennis', 'Walk', 'Tennis'] }), ['Walk', 'Tennis', 'Free']);
  assert.deepEqual(getActivityCategories({ category: 'Music', categories: [] }), ['Music']);
  assert.deepEqual(getActivityCategories({ categories: ['#custom', 'Free'] }), ['Free']);
  assert.deepEqual(getActivityCategories(null), []);
});

test('activity category filtering requires every selected tag and supports Set selections', () => {
  const activity = { categories: ['Tennis', 'Free', 'Beginner', 'One on one'] };
  assert.equal(matchesActivityCategories(activity, []), true);
  assert.equal(matchesActivityCategories(activity, new Set(['Tennis', 'Free', 'Beginner'])), true);
  assert.equal(matchesActivityCategories(activity, ['Tennis', 'Fee']), false);
  assert.equal(matchesActivityCategories(activity, ['Free', 'Advanced']), false);
  assert.equal(matchesActivityCategories(activity, ['tennis']), false, 'aliases never become stored filter values');
  assert.equal(matchesActivityCategories({ category: 'Walk' }, ['Walk']), true);
});

test('search finds predefined categories through case, punctuation and common aliases', () => {
  for (const query of ['2on2', 'two on two', 'two-on-two', '2-on-2', '2v2']) assert.ok(searchCategories(query).includes('2 on 2'), query);
  for (const query of ['ONE-ON-ONE', 'oneonone', '1 on 1', '1on1']) assert.ok(searchCategories(query).includes('One on one'), query);
  assert.ok(searchCategories('paid').includes('Fee'));
  assert.ok(searchCategories('café').includes('Drink / Coffee'));
  assert.ok(searchCategories('jogging').includes('Running'));
  assert.ok(searchCategories('beginner').includes('Beginner'));
  assert.deepEqual(searchCategories('not-a-real-category'), []);
  assert.deepEqual(searchCategories(''), CATEGORIES);
  assert.ok(searchCategories('tennis').every(category => CATEGORIES.includes(category)));
});

test('create and edit validation accept twelve predefined tags and reject freeform or excess categories', () => {
  const chosen = CATEGORIES.filter(category => category !== 'Phone Call').slice(0, 12);
  assert.equal(normalizeNewActivity({ ...details, categories: chosen }).categories.length, 12);
  assert.equal(activityChanges({ categories: chosen }).categories.length, 12);
  for (const categories of [[], [...chosen, 'Fee'], ['#tennis'], ['tennis'], ['2on2']]) {
    assert.throws(() => normalizeNewActivity({ ...details, categories }));
    assert.throws(() => activityChanges({ categories }));
  }
  assert.throws(() => activityChanges({ category: '#custom' }));
});

test('Phone Call works as a regular category without clearing physical location', () => {
  const chosen = CATEGORIES.filter(category => category !== 'Phone Call').slice(0, 11);
  const withPhone = normalizeNewActivity({ ...details, categories: ['Phone Call', ...chosen], meeting_lat: 59.9, meeting_lng: 10.7 });
  assert.equal(withPhone.categories.length, 12); assert.ok(withPhone.categories.includes('Phone Call'));
  assert.equal(withPhone.is_phone_call, false); assert.equal(withPhone.city, 'Oslo');
  assert.equal(withPhone.meeting_lat, 59.9); assert.equal(withPhone.meeting_lng, 10.7);
  assert.throws(() => normalizeNewActivity({ ...details, categories: [...chosen, 'Phone Call', 'Fee'] }));
});

test('editing preserves expanded tags and same-primary legacy edits; reorder saves create no notifications', async () => {
  const store = await demo();
  const created = await store.createActivity({ ...details, categories: ['Tennis', 'Free', 'Beginner', 'One on one'] });
  store.state.activity_likes = [{ activity_id: created.id, user_id: 'interested' }];
  const unchanged = await store.updateActivity(created.id, { categories: ['One on one', 'Beginner', 'Free', 'Tennis'] }, created.updated_at);
  assert.equal(unchanged.changed, false); assert.equal(unchanged.updated_at, created.updated_at);
  assert.equal(store.state.activity_notifications.filter(note => note.kind === 'activity_updated').length, 0);
  const samePrimary = await store.updateActivity(created.id, { category: created.category }, created.updated_at);
  assert.equal(samePrimary.changed, false); assert.deepEqual(samePrimary.categories, created.categories);
  const edited = await store.updateActivity(created.id, { description: 'Bring two rackets' }, created.updated_at);
  assert.deepEqual(edited.categories, created.categories); assert.equal(edited.is_phone_call, false);
  const updates = store.state.activity_notifications.filter(note => note.kind === 'activity_updated');
  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0].change_fields, ['description']);
});

test('selecting Phone Call category after check-in keeps normal meetup behavior', async () => {
  const store = await demo();
  const created = await store.createActivity({ ...details, categories: ['Tennis', 'Beginner', 'Free'] });
  store.state.participants.find(row => row.activity_id === created.id).checked_in_at = new Date().toISOString();
  const updated = await store.updateActivity(created.id, { categories: ['Phone Call'] }, created.updated_at);
  assert.deepEqual(updated.categories, ['Phone Call']);
  assert.equal(store.state.activities.find(row => row.id === created.id).is_phone_call, false);
});

test('live and demo create use identical category normalization and persist all requested tags', async () => {
  const store = new LiveStore(); store.user = { id: 'host' }; store.profile = { id: 'host' }; let inserted;
  store.supabase = { from(table) {
    if (table === 'participants') return { insert: async () => ({ error: null }) };
    assert.equal(table, 'activities');
    return { insert(payload) { inserted = payload; return this; }, select() { return this; },
      single: async () => ({ data: { id: 'activity', ...inserted }, error: null }) };
  } };
  const input = { ...details, categories: ['Free', 'Tennis', 'Beginner', 'One on one'], title: '  Tennis  ' };
  const live = await store.createActivity(input), local = await demo(), saved = await local.createActivity(input);
  assert.deepEqual(live.categories, saved.categories); assert.equal(live.category, saved.category);
  assert.equal(live.title, 'Tennis'); assert.equal(live.start_time, saved.start_time);
  assert.equal(inserted.categories.length, 4);
});

test('live create never retries by dropping categories when the server rejects them', async () => {
  const store = new LiveStore(); store.user = { id: 'host' }; store.profile = { id: 'host' }; let calls = 0;
  const failure = { code: '23514', message: 'Choose valid activity categories' };
  store.supabase = { from(table) {
    assert.equal(table, 'activities');
    return { insert(payload) { calls++; assert.ok(payload.categories.includes('Tennis')); return this; }, select() { return this; },
      single: async () => ({ data: null, error: failure }) };
  } };
  await assert.rejects(store.createActivity({ ...details, categories: ['Tennis', 'Free'] }), error => error === failure);
  assert.equal(calls, 1);
  await assert.rejects(store.createActivity({ ...details, categories: ['#freeform'] }));
  assert.equal(calls, 1, 'invalid custom categories are rejected before any network request');
});

test('live create rolls back orphaned activity if inserting host participant fails', async () => {
  const store = new LiveStore(); store.user = { id: 'host' }; store.profile = { id: 'host' };
  const rpcCalls = [];
  const failure = new Error('Participant insert failed');
  store.supabase = {
    from(table) {
      if (table === 'activities') {
        return { insert(payload) { return { select() { return { single: async () => ({ data: { id: 'orphan-act', ...payload }, error: null }) }; } }; } };
      }
      assert.equal(table, 'participants');
      return { insert: async () => ({ error: failure }) };
    },
    rpc: async (name, args) => { rpcCalls.push({ name, args }); return { data: { id: args.p_activity_id }, error: null }; },
  };
  await assert.rejects(store.createActivity({ ...details, categories: ['Walk'] }), error => error === failure);
  assert.deepEqual(rpcCalls, [{ name: 'delete_activity', args: { p_activity_id: 'orphan-act' } }]);
});
