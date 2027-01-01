import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORY_GROUPS, CATEGORIES, DISCOVERY_CATEGORIES, HIDDEN_CATEGORIES, MAX_ACTIVITY_CATEGORIES, MAX_CATEGORY_LENGTH } from '../public/js/constants.js';
import { PICKER_TONE_TABS, QUICK_VIBE_FILTERS, buildCategoryPickerSections, canonicalizeCategories, getActivityCategories, getCardToneMeta, getCategoryTone, matchesActivityCategories, matchesActivitySearch, matchesActivityTone, normalizeCategoryTag, searchCategories } from '../public/js/categories.js';
import { activityChanges, normalizeActivity, normalizeNewActivity, parseCreateLinkParams } from '../public/js/activity-data.js';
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
  assert.equal(CATEGORIES.length, 319); assert.equal(new Set(CATEGORIES).size, CATEGORIES.length);
  assert.deepEqual(CATEGORIES.slice(0, 7), legacy); assert.equal(MAX_ACTIVITY_CATEGORIES, 12);
  assert.equal(MAX_CATEGORY_LENGTH, 30);
  assert.equal(HIDDEN_CATEGORIES.has('Humane Help'), true);
  assert.equal(searchCategories('humane').includes('Humane Help'), false);
  for (const value of ['Food', 'Companion', 'Physical activity', 'Workout', 'Running', 'Group activity', 'One on one', 'Pair', '2 on 2', 'Free', 'Fee', 'Beginner', 'Fun', 'Movement', 'Tennis', 'Talking', 'Hanging out', 'Sauna', 'Chess', 'Thrifting', 'Book club', 'Meditation', 'Horseback riding', 'Horse care', 'Pet sitting', 'Animals / Pets', 'Urgent help', 'Quick favor', 'Help', 'Care', 'Caretaking', 'Lending a hand', 'Urgent', 'Hurry', 'Last minute', 'Cat care', 'Need help now', 'Moving help', 'Waffles', 'Pottery', 'Coding / Tech', 'Bouldering', 'Ice skating', 'Assembly / IKEA', 'Rave', 'Party', 'Bingo', 'Lottery', 'Clubbing', 'Festival', 'Bonfire', 'Salsa / Bachata', 'Matcha', 'Cat cafe', 'Bike repair', 'Jump start car']) {
    assert.ok(CATEGORIES.includes(value), `Missing ${value}`);
  }
  assert.ok(searchCategories('chat').includes('Talking'));
  assert.ok(searchCategories('badstue').includes('Sauna'));
  assert.ok(searchCategories('watch my dog').includes('Pet sitting'));
  assert.ok(searchCategories('emergency').includes('Urgent help'));
  assert.ok(searchCategories('emergency').includes('Urgent'));
  assert.ok(searchCategories('horses').includes('Horseback riding'));
  assert.ok(searchCategories('horses').includes('Horse care'));
  assert.ok(searchCategories('ikea').includes('Assembly / IKEA'));
  assert.ok(searchCategories('sup').includes('Paddleboarding'));
  assert.ok(searchCategories('ceramics').includes('Pottery'));
  assert.ok(searchCategories('techno').includes('Rave'));
  assert.ok(searchCategories('vorspiel').includes('Pregame'));
  assert.ok(searchCategories('vorspiel').includes('Party'));
  assert.ok(searchCategories('lotto').includes('Lottery'));
  assert.ok(searchCategories('bingo night').includes('Bingo'));
  assert.equal(getCategoryTone('Walk'), 'green');
  assert.equal(getCategoryTone('Bouldering'), 'teal');
  assert.equal(getCategoryTone('Physical activity'), 'teal');
  assert.equal(getCategoryTone('Drink / Coffee'), 'amber');
  assert.equal(getCategoryTone('Waffles'), 'amber');
  assert.equal(getCategoryTone('Talking'), 'blue');
  assert.equal(getCategoryTone('Pottery'), 'gold');
  assert.equal(getCategoryTone('Creative'), 'gold');
  assert.equal(getCategoryTone('Art'), 'gold');
  assert.equal(getCategoryTone('Painting'), 'gold');
  assert.equal(getCategoryTone('Photography'), 'gold');
  assert.equal(getCategoryTone('Jam session'), 'gold');
  assert.equal(getCategoryTone('Filmmaking'), 'gold');
  assert.equal(getCategoryTone('Indoors'), 'plum');
  assert.equal(getCategoryTone('Board games'), 'plum');
  assert.equal(getCategoryTone('Errands'), 'pink');
  assert.equal(getCategoryTone('Road trip'), 'green');
  assert.equal(getCategoryTone('Day trip'), 'green');
  assert.equal(getCategoryTone('Study'), 'plum');
  assert.equal(getCategoryTone('Coding / Tech'), 'plum');
  assert.equal(getCategoryTone('Dog walk'), 'brown');
  assert.equal(getCategoryTone('Horseback riding'), 'brown');
  assert.equal(getCategoryTone('Cat care'), 'brown');
  assert.equal(getCategoryTone('Urgent'), 'red');
  assert.equal(getCategoryTone('Urgent help'), 'red');
  assert.equal(getCategoryTone('Need help now'), 'red');
  assert.equal(getCategoryTone('Hurry'), 'red');
  assert.equal(getCategoryTone('Last minute'), 'red');
  assert.equal(getCategoryTone('Help'), 'pink');
  assert.equal(getCategoryTone('Care'), 'pink');
  assert.equal(getCategoryTone('Caretaking'), 'pink');
  assert.equal(getCategoryTone('Quick favor'), 'pink');
  assert.equal(getCategoryTone('Moving help'), 'pink');
  assert.equal(getCategoryTone('Volunteering'), 'pink');
  assert.equal(getCategoryTone('Humane Help'), 'pink');
  assert.equal(getCategoryTone('Free'), 'green');
  assert.equal(getCategoryTone('Dog agility'), 'brown');
  assert.equal(getCategoryTone('Emergency ride'), 'red');
  assert.equal(getCategoryTone('Herb garden care'), 'pink');
  assert.equal(getCategoryTone('Glassblowing'), 'rainbow');
  assert.equal(getCategoryTone('Rave'), 'blue');
  assert.equal(getCategoryTone('Party'), 'blue');
  assert.equal(getCategoryTone('Lottery'), 'blue');
  assert.equal(getCategoryTone('Bingo'), 'plum');
  assert.equal(getCategoryTone('Bonfire'), 'green');
  assert.equal(getCategoryTone('Salsa / Bachata'), 'teal');
  assert.equal(getCategoryTone('Matcha'), 'amber');
  assert.equal(getCategoryTone('Cat cafe'), 'brown');
  assert.equal(getCategoryTone('Bike repair'), 'pink');
  assert.equal(getCategoryTone('Jump start car'), 'red');
  for (const sport of ['Badminton', 'Kayaking', 'Surfing', 'Paddleboarding', 'Rowing', 'Orienteering', 'Wild swimming', 'Snorkeling', 'Scuba diving', 'Canoeing', 'Rafting', 'Snowshoeing', 'Dancing']) {
    assert.equal(getCategoryTone(sport), 'teal', `Expected teal for ${sport}`);
  }
  assert.equal(matchesActivityTone({ categories: ['Kayaking'] }, 'green'), true);
  assert.equal(matchesActivityTone({ categories: ['Dancing'] }, 'blue'), true);
  assert.equal(matchesActivityTone({ categories: ['Snowshoeing'] }, 'green'), true);
  assert.equal(getCategoryTone('Quiz'), 'blue');
  assert.equal(getCategoryTone('Mini golf'), 'blue');
  assert.equal(getCategoryTone('Laser tag'), 'blue');
  assert.equal(getCategoryTone('Art gallery'), 'gold');
  assert.equal(getCategoryTone('Music production'), 'gold');
  assert.equal(getCategoryTone('Podcasting'), 'gold');
  assert.equal(matchesActivityTone({ categories: ['Mini golf'] }, 'green'), true);
  assert.equal(matchesActivityTone({ categories: ['Laser tag'] }, 'teal'), true);
});

test('legacy category rows and multi-category rows read in stable canonical order with valid custom tags', () => {
  for (const category of legacy) assert.deepEqual(getActivityCategories({ category }), [category]);
  assert.deepEqual(getActivityCategories({ category: 'Tennis', categories: ['Free', 'Tennis', 'Walk', 'Tennis'] }), ['Walk', 'Tennis', 'Free']);
  assert.deepEqual(getActivityCategories({ category: 'Music', categories: [] }), ['Music']);
  assert.deepEqual(getActivityCategories({ categories: ['#custom', 'Free', 'Glassblowing', 'Beekeeping'] }), ['Free', 'Beekeeping', 'Glassblowing']);
  assert.deepEqual(getActivityCategories(null), []);
  assert.equal(normalizeCategoryTag('  dog   walk '), 'Dog walk');
  assert.equal(normalizeCategoryTag('Glassblowing'), 'Glassblowing');
  assert.equal(normalizeCategoryTag('#bad'), null);
  assert.equal(normalizeCategoryTag('   '), null);
  assert.equal(normalizeCategoryTag('a'.repeat(31)), null);
  assert.deepEqual(canonicalizeCategories(['tennis', 'Glassblowing', 'glassblowing', 'Walk']), ['Walk', 'Tennis', 'Glassblowing']);
});

test('activity category filtering requires every selected tag and supports Set selections', () => {
  const activity = { categories: ['Tennis', 'Free', 'Beginner', 'One on one', 'Glassblowing'] };
  assert.equal(matchesActivityCategories(activity, []), true);
  assert.equal(matchesActivityCategories(activity, new Set(['Tennis', 'Free', 'Beginner'])), true);
  assert.equal(matchesActivityCategories(activity, ['Glassblowing']), true);
  assert.equal(matchesActivityCategories(activity, ['glassblowing']), true);
  assert.equal(matchesActivityCategories(activity, ['Tennis', 'Fee']), false);
  assert.equal(matchesActivityCategories(activity, ['Free', 'Advanced']), false);
  assert.equal(matchesActivityCategories({ category: 'Walk' }, ['Walk']), true);
});

test('quick vibe tone filtering uses 8 unique-color pills with Food & Drink and crossover matching', () => {
  assert.deepEqual(QUICK_VIBE_FILTERS.map(v => v.key), ['', 'green', 'teal', 'plum', 'amber', 'blue', 'gold', 'brown', 'pink', 'red', 'rainbow']);
  assert.equal(QUICK_VIBE_FILTERS.find(v => v.key === 'amber').label, 'Food & Drink');
  assert.equal(matchesActivityTone({ categories: ['Walk'] }, ''), true);
  assert.equal(matchesActivityTone({ categories: ['Walk', 'Free'] }, 'green'), true);
  assert.equal(matchesActivityTone({ categories: ['Physical activity'] }, 'teal'), true);
  assert.equal(matchesActivityTone({ categories: ['Morning jog'] }, 'teal'), true);
  assert.equal(matchesActivityTone({ categories: ['Outdoor workout'] }, 'teal'), true);
  assert.equal(matchesActivityTone({ categories: ['Indoors'] }, 'plum'), true);
  assert.equal(matchesActivityTone({ categories: ['Road trip'] }, 'green'), true);
  assert.equal(matchesActivityTone({ categories: ['Road trip'] }, 'blue'), true);
  assert.equal(matchesActivityTone({ categories: ['Road trip'] }, 'amber'), false);
  assert.equal(matchesActivityTone({ categories: ['Coffee walk'] }, 'amber'), true);
  assert.equal(matchesActivityTone({ categories: ['Coffee walk'] }, 'green'), true);
  assert.equal(matchesActivityTone({ categories: ['Dog walk'] }, 'brown'), true);
  assert.equal(matchesActivityTone({ categories: ['Dog walk'] }, 'green'), true);
  assert.equal(matchesActivityTone({ categories: ['Board games'] }, 'plum'), true);
  assert.equal(matchesActivityTone({ categories: ['Board games'] }, 'blue'), true);
  assert.equal(matchesActivityTone({ categories: ['Hiking'] }, 'green'), true);
  assert.equal(matchesActivityTone({ categories: ['Hiking'] }, 'teal'), true);
  assert.equal(matchesActivityTone({ categories: ['Urgent help'] }, 'red'), true);
  assert.equal(matchesActivityTone({ categories: ['Urgent help'] }, 'pink'), true);
  assert.equal(matchesActivityTone({ categories: ['Drink / Coffee'] }, 'amber'), true);
  assert.equal(matchesActivityTone({ categories: ['Pizza'] }, 'amber'), true);
  assert.equal(matchesActivityTone({ categories: ['Talking'] }, 'blue'), true);
  assert.equal(matchesActivityTone({ categories: ['Dog agility'] }, 'brown'), true);
  assert.equal(matchesActivityTone({ categories: ['Herb garden care'] }, 'pink'), true);
  assert.equal(matchesActivityTone({ categories: ['Emergency ride'] }, 'red'), true);
  assert.equal(matchesActivityTone({ categories: ['Walk'] }, 'red'), false);
  assert.equal(matchesActivityTone({ categories: ['Bingo'] }, 'blue'), true);
  assert.equal(matchesActivityTone({ categories: ['Bonfire'] }, 'blue'), true);
  assert.equal(matchesActivityTone({ categories: ['Cat cafe'] }, 'amber'), true);
  assert.equal(matchesActivityTone({ categories: ['Glassblowing'] }, 'rainbow'), true);
});

test('search finds predefined categories through case, punctuation and common aliases', () => {
  for (const query of ['2on2', 'two on two', 'two-on-two', '2-on-2', '2v2']) assert.ok(searchCategories(query).includes('2 on 2'), query);
  for (const query of ['ONE-ON-ONE', 'oneonone', '1 on 1', '1on1']) assert.ok(searchCategories(query).includes('One on one'), query);
  assert.ok(searchCategories('paid').includes('Fee'));
  assert.ok(searchCategories('café').includes('Drink / Coffee'));
  assert.ok(searchCategories('jogging').includes('Running'));
  assert.ok(searchCategories('beginner').includes('Beginner'));
  assert.deepEqual(searchCategories('not-a-real-category'), []);
  assert.equal(searchCategories('').length, DISCOVERY_CATEGORIES.length - HIDDEN_CATEGORIES.size);
  assert.ok(searchCategories('tennis').every(category => DISCOVERY_CATEGORIES.includes(category)));
  assert.deepEqual(searchCategories('glassblowing', ['Glassblowing']), ['Glassblowing']);
});

test('create and edit validation accept hybrid tags and reject malformed or excess categories', () => {
  const chosen = CATEGORIES.filter(category => category !== 'Phone Call').slice(0, 12);
  assert.equal(normalizeNewActivity({ ...details, categories: chosen }).categories.length, 12);
  assert.equal(activityChanges({ categories: chosen }).categories.length, 12);
  assert.deepEqual(normalizeNewActivity({ ...details, categories: ['Glassblowing', 'tennis'] }).categories, ['Tennis', 'Glassblowing']);
  assert.deepEqual(activityChanges({ categories: ['Glassblowing'] }).categories, ['Glassblowing']);
  for (const categories of [[], [...chosen, 'Fee'], ['#tennis'], ['   '], ['x'.repeat(31)]]) {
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

test('getCardToneMeta orders urgent red first, skips stone secondary tones, and caps stripes at 3', () => {
  assert.deepEqual(getCardToneMeta({ categories: ['Walk'] }).stripeTones, ['green']);
  assert.deepEqual(getCardToneMeta({ categories: ['Pet sitting', 'Urgent', 'Free'] }), {
    primaryTone: 'red',
    stripeTones: ['red', 'brown'],
    stripeStyle: '--stripe-1:var(--accent-red);--stripe-2:var(--accent-brown)',
  });
  assert.deepEqual(getCardToneMeta({ categories: ['Horse care', 'Help', 'Waffles', 'Pottery', 'Free'] }).stripeTones, ['brown', 'pink', 'amber']);
  assert.equal(getCardToneMeta({ categories: ['Free'] }).primaryTone, 'green');
});

test('category picker groups discovery tags into color sections sorted A-Z and supports tone filtering with crossovers', () => {
  assert.equal(PICKER_TONE_TABS.length, 10);
  assert.deepEqual(PICKER_TONE_TABS.map(t => t.key), ['', 'green', 'teal', 'plum', 'amber', 'blue', 'gold', 'brown', 'pink', 'red']);
  const sections = buildCategoryPickerSections(searchCategories(''));
  assert.deepEqual(
    sections.map(s => s.label),
    ['Outdoors', 'Physical activity', 'Indoors', 'Food & Drink', 'Social', 'Creative', 'Animals / Pets', 'Help', 'Urgent', 'Other', 'People', 'Level', 'Cost', 'Vibe']
  );
  const allItems = sections.flatMap(s => s.categories);
  assert.equal(allItems.length, DISCOVERY_CATEGORIES.length - HIDDEN_CATEGORIES.size);
  assert.equal(new Set(allItems).size, allItems.length);
  for (const main of ['Outdoors', 'Physical activity', 'Indoors', 'Food & Drink', 'Social', 'Creative', 'Animals / Pets', 'Help', 'Urgent', 'Other']) {
    const section = sections.find(s => s.label === main);
    assert.equal(section.mainCategory, main);
    if (section.categories.includes(main)) assert.equal(section.categories[0], main);
  }
  assert.equal(getCategoryTone('Food & Drink'), 'amber');
  assert.equal(getCategoryTone('Challenge'), 'orange');
  assert.equal(getCategoryTone('Dare'), 'magenta');
  assert.equal(CATEGORIES.includes('Friendly dare'), false);
  assert.equal(CATEGORIES.includes('Dare'), true);
  assert.equal(getCategoryTone('Bathing'), 'green');
  assert.equal(getCategoryTone('Cold plunge'), 'teal');
  assert.equal(getCategoryTone('Coffee crawl'), 'amber');
  assert.equal(getCategoryTone('Photo challenge'), 'gold');
  assert.equal(getCategoryTone('Blind book swap'), 'plum');
  assert.equal(getCategoryTone('Playful'), 'magenta');
  assert.equal(getCategoryTone('Friendly'), 'amber');
  assert.equal(getCategoryTone('Fun'), 'gold');
  assert.equal(getCategoryTone('Spontaneous'), 'orange');
  assert.equal(getCategoryTone('One on one'), 'pink');
  assert.equal(getCategoryTone('Pair'), 'pink');
  assert.equal(getCategoryTone('Companion'), 'amber');
  assert.equal(getCategoryTone('2 on 2'), 'teal');
  assert.equal(getCategoryTone('Small group'), 'indigo');
  assert.equal(getCategoryTone('Group activity'), 'blue');
  assert.equal(getCategoryTone('Beginner'), 'green');
  assert.equal(getCategoryTone('Intermediate'), 'amber');
  assert.equal(getCategoryTone('Advanced'), 'red');
  assert.equal(getCategoryTone('All levels'), 'teal');
  assert.equal(getCategoryTone('Fee'), 'amber');
  assert.equal(getCategoryTone('Other'), 'indigo');
  assert.equal(matchesActivityTone({ categories: ['Chess', 'Free', 'Beginner', 'Advanced', 'One on one'] }, 'green'), false);
  assert.equal(matchesActivityTone({ categories: ['Chess', 'Free', 'Beginner', 'Advanced', 'One on one'] }, 'red'), false);
  assert.equal(matchesActivityTone({ categories: ['Chess', 'Free', 'Beginner', 'Advanced', 'One on one'] }, 'pink'), false);
  assert.equal(CATEGORIES.includes('No phones'), false);
  const pFiltered = buildCategoryPickerSections(searchCategories('p'));
  for (const main of ['Outdoors', 'Physical activity', 'Indoors', 'Food & Drink', 'Creative']) {
    const section = pFiltered.find(s => s.label === main);
    assert.equal(section.mainCategory, main, `Expected ${main} banner to stay pickable while searching "p"`);
  }
  const food = sections.find(s => s.label === 'Food & Drink').categories;
  assert.deepEqual(food.slice(0, 2), ['Drink / Coffee', 'Food']);
  const social = sections.find(s => s.label === 'Social').categories;
  assert.ok(social.indexOf('Clubbing') < social.indexOf('Party'));
  assert.ok(social.indexOf('Party') < social.indexOf('Rave'));
  const blueFiltered = buildCategoryPickerSections(searchCategories(''), 'blue');
  assert.equal(blueFiltered.length, 1);
  assert.equal(blueFiltered[0].label, 'Social');
  assert.equal(blueFiltered[0].mainCategory, 'Social');
  assert.equal(blueFiltered[0].categories[0], 'Social');
  for (const tag of ['Rave', 'Party', 'Lottery', 'Bingo', 'Bonfire']) {
    assert.ok(blueFiltered[0].categories.includes(tag), `Missing ${tag} in blue filter`);
  }
});

test('parseCreateLinkParams parses prefilled ?create= deep links and sanitizes bad values', () => {
  assert.equal(parseCreateLinkParams('?category=Walk', '2026-12-26'), null);
  assert.equal(parseCreateLinkParams('?create=0&category=Walk', '2026-12-26'), null);
  assert.deepEqual(
    parseCreateLinkParams('?create=1&category=rave,Social,Beekeeping&title=Late+rave&city=Oslo&spot=Blå&description=Come+dance&people=6&date=2027-05-01&time=22:00', '2026-12-26'),
    {
      prefillCategories: ['Rave', 'Social', 'Beekeeping'],
      prefillTitle: 'Late rave',
      prefillDescription: 'Come dance',
      prefillCity: 'Oslo',
      prefillSpot: 'Blå',
      prefillMaxPeople: 6,
      prefillDate: '2027-05-01',
      prefillStart: '22:00',
    }
  );
  assert.deepEqual(
    parseCreateLinkParams('?create=true&category=%23bad,Walk&people=99&date=2020-01-01&time=25:99', '2026-12-26'),
    { prefillCategories: ['Walk'] }
  );
  assert.deepEqual(parseCreateLinkParams('?create=1&people=1', '2026-12-26'), {});
});

test('D1 multilingual search matches activities across EN, NO, SV, ES, AR, SO, UR without false positives', () => {
  for (const term of ['gåtur', 'promenad', 'caminar', 'مشي', 'socod', 'چلنا']) {
    assert.ok(searchCategories(term).includes('Walk'), `Walk missing ${term}`);
    assert.equal(matchesActivitySearch({ title: 'Evening stroll', city: 'Oslo', categories: ['Walk'] }, term), true, term);
  }
  for (const term of ['kaffe', 'fika', 'café', 'قهوة', 'qaxwo', 'کافی']) {
    assert.ok(searchCategories(term).includes('Drink / Coffee'), `Coffee missing ${term}`);
    assert.equal(matchesActivitySearch({ title: 'Morning brew', city: 'Oslo', categories: ['Drink / Coffee'] }, term), true, term);
  }
  for (const term of ['fotball', 'fútbol', 'كرة قدم', 'kubad', 'فٹبال']) {
    assert.ok(searchCategories(term).includes('Football'), `Football missing ${term}`);
    assert.equal(matchesActivitySearch({ title: '5-a-side match', city: 'Oslo', categories: ['Football'] }, term), true, term);
  }
  assert.ok(searchCategories('øl').includes('Pub / Bar'));
  assert.equal(matchesActivitySearch({ title: 'Morning brew', city: 'Oslo', categories: ['Drink / Coffee'] }, 'kaffe oslo'), true);
  assert.equal(matchesActivitySearch({ title: 'Morning brew', city: 'Oslo', categories: ['Drink / Coffee'] }, 'kaffe bergen'), false);
  for (const term of ['guide', 'tourist', 'local guide', 'omvisning', 'turista', 'سياحة', 'dalxiis', 'سیاح']) {
    assert.ok(searchCategories(term).includes('Explore the city'), `Explore missing ${term}`);
    assert.equal(matchesActivitySearch({ title: 'City stroll', city: 'Oslo', categories: ['Explore the city'] }, term), true, term);
  }
  assert.ok(searchCategories('backpacker').includes('New in town'));
  assert.ok(searchCategories('solo traveler').includes('New in town'));
});
