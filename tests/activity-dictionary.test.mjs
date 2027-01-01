import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVITY_DICTIONARY, CATEGORY_ALIAS_EXTENSIONS } from '../public/js/activity-dictionary.js';
import { CATEGORIES, DISCOVERY_CATEGORIES, HIDDEN_CATEGORIES, MAX_ACTIVITY_CATEGORIES, MAX_CATEGORY_LENGTH } from '../public/js/constants.js';
import { buildCategoryPickerSections, canonicalizeCategories, getCategoryFilterTones, getCategoryTone, matchesActivityCategories, normalizeCategoryTag, searchCategories } from '../public/js/categories.js';
import { DemoStore } from '../public/js/demo-store.js';

const names = ACTIVITY_DICTIONARY.map(entry => entry.name);
const visibleNames = DISCOVERY_CATEGORIES.filter(name => !HIDDEN_CATEGORIES.has(name));
const validTones = new Set(['green', 'teal', 'plum', 'amber', 'blue', 'gold', 'brown', 'pink', 'red', 'indigo', 'orange', 'magenta']);
const details = {
  title: 'Try an activity together', description: 'A fictional dictionary test.',
  city: 'Oslo', meeting_spot: 'Test meeting place', activity_date: '2027-02-03',
  start_time: '15:00', end_time: '16:00', max_people: 4,
};
const preferences = activity_categories => ({ enabled: true, new_activities: true, new_posts: true, activity_categories });

afterEach(() => { delete globalThis.localStorage; });
async function demo() {
  const saved = new Map();
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
  const store = new DemoStore();
  await store.init();
  return store;
}
async function reloadDemo() {
  const store = new DemoStore();
  await store.init();
  return store;
}

test('discovery suggestions are valid and unique without changing the canonical 319 tags', () => {
  assert.equal(CATEGORIES.length, 319);
  assert.equal(MAX_ACTIVITY_CATEGORIES, 12);
  assert.equal(MAX_CATEGORY_LENGTH, 30);
  assert.ok(names.length > 0);
  assert.equal(new Set(names.map(name => name.toLowerCase())).size, names.length);
  const base = new Set(CATEGORIES.map(name => name.toLowerCase()));
  for (const entry of ACTIVITY_DICTIONARY) {
    assert.equal(typeof entry.name, 'string');
    assert.equal(entry.name, entry.name.trim());
    assert.ok(entry.name.length >= 1 && entry.name.length <= MAX_CATEGORY_LENGTH, entry.name);
    assert.doesNotMatch(entry.name, /[#\u0000-\u001f\u007f]/);
    assert.equal(base.has(entry.name.toLowerCase()), false, `Already canonical: ${entry.name}`);
    assert.equal(normalizeCategoryTag(entry.name), entry.name);
    assert.ok(validTones.has(entry.tone), `${entry.name}: ${entry.tone}`);
    assert.ok(Array.isArray(entry.aliases) && entry.aliases.length > 0, entry.name);
    for (const tone of entry.extraTones || []) assert.ok(validTones.has(tone), `${entry.name}: ${tone}`);
  }
  assert.deepEqual(DISCOVERY_CATEGORIES, [...CATEGORIES, ...names]);
});

test('each suggestion and alias is discoverable with case-insensitive tone lookup', () => {
  for (const entry of ACTIVITY_DICTIONARY) {
    assert.equal(searchCategories(entry.name)[0], entry.name, entry.name);
    assert.equal(getCategoryTone(entry.name.toLowerCase()), entry.tone, entry.name);
    assert.equal(getCategoryTone(entry.name.toUpperCase()), entry.tone, entry.name);
    assert.deepEqual(getCategoryFilterTones(entry.name.toLowerCase()), [...new Set([entry.tone, ...(entry.extraTones || [])])], entry.name);
    for (const alias of entry.aliases) {
      assert.equal(typeof alias, 'string');
      assert.ok(alias.trim());
      assert.ok(searchCategories(alias.toUpperCase()).includes(entry.name), `${alias} → ${entry.name}`);
    }
  }
});

test('alias extensions target existing categories and do not require exclusive ranking', () => {
  for (const [name, aliases] of Object.entries(CATEGORY_ALIAS_EXTENSIONS)) {
    assert.ok(CATEGORIES.includes(name), `Unknown canonical category: ${name}`);
    assert.ok(Array.isArray(aliases) && aliases.length > 0, name);
    for (const alias of aliases) {
      assert.equal(typeof alias, 'string');
      assert.ok(alias.trim());
      assert.ok(searchCategories(alias.toUpperCase()).includes(name), `${alias} → ${name}`);
    }
  }
});

test('exact MMA outranks substring matches and empty search preserves catalog order', () => {
  assert.equal(searchCategories('MMA')[0], 'MMA');
  assert.equal(searchCategories('  mma  ')[0], 'MMA');
  assert.deepEqual(searchCategories(''), visibleNames);
  assert.deepEqual(searchCategories('   '), visibleNames);
});

test('all visible discovery categories occur in exactly one unfiltered picker section', () => {
  const sections = buildCategoryPickerSections(searchCategories(''));
  const actual = sections.flatMap(section => section.categories);
  assert.equal(actual.length, visibleNames.length);
  assert.equal(new Set(actual).size, actual.length);
  assert.deepEqual(new Set(actual), new Set(visibleNames));
  for (const entry of ACTIVITY_DICTIONARY) {
    for (const tone of [entry.tone, ...(entry.extraTones || [])]) {
      const filtered = buildCategoryPickerSections(new Set([entry.name]), tone).flatMap(section => section.categories);
      assert.deepEqual(filtered, [entry.name], `${entry.name} under ${tone}`);
    }
  }
});

test('discovery does not recase historical custom tags or change canonical storage order', () => {
  for (const name of names) {
    assert.equal(normalizeCategoryTag(name.toLowerCase()), name.toLowerCase(), name);
  }
  assert.deepEqual(canonicalizeCategories(['mma', 'Walk', 'MMA', 'Free', 'Beginner', 'barre']),
    ['Walk', 'Beginner', 'Free', 'barre', 'mma']);
  assert.deepEqual(canonicalizeCategories(['MMA', 'mma']), ['MMA']);
  assert.deepEqual(canonicalizeCategories(['mma', 'MMA']), ['mma']);
  assert.deepEqual(canonicalizeCategories(['tennis', 'Walk', 'Free']), ['Walk', 'Tennis', 'Free']);
});

test('selected category modifiers remain exact AND requirements including unknown cost', () => {
  const activity = { categories: ['mma', 'Free', 'Beginner'] };
  assert.equal(matchesActivityCategories(activity, ['MMA', 'Free', 'Beginner']), true);
  assert.equal(matchesActivityCategories(activity, ['MMA', 'Fee']), false);
  assert.equal(matchesActivityCategories(activity, ['MMA', 'All levels']), false);
  assert.equal(matchesActivityCategories(activity, ['MMA', 'Barre']), false);
  assert.equal(matchesActivityCategories({ categories: ['MMA', 'Beginner'] }, ['MMA', 'Free']), false);
});

test('demo create, edit and reload retain discovery tags through the custom storage path', async () => {
  const store = await demo();
  const created = await store.createActivity({ ...details, categories: ['MMA', 'Free', 'Beginner'] });
  assert.deepEqual(created.categories, ['Beginner', 'Free', 'MMA']);
  assert.equal(created.category, 'Beginner');
  const edited = await store.updateActivity(created.id,
    { categories: ['mma', 'Barre', 'All levels', 'Free'] }, created.updated_at);
  assert.deepEqual(edited.categories, ['All levels', 'Free', 'Barre', 'mma']);
  const reloaded = await reloadDemo();
  const restored = (await reloaded.listActivities()).find(activity => activity.id === created.id);
  assert.deepEqual(restored.categories, edited.categories);
  assert.equal(restored.category, 'All levels');
});

test('new suggestions respect the existing twelve-category activity limit on create and edit', async () => {
  const store = await demo();
  const chosen = names.slice(0, MAX_ACTIVITY_CATEGORIES);
  assert.equal(chosen.length, MAX_ACTIVITY_CATEGORIES);
  const created = await store.createActivity({ ...details, categories: chosen });
  assert.equal(created.categories.length, MAX_ACTIVITY_CATEGORIES);
  assert.deepEqual(new Set(created.categories), new Set(chosen));
  const tooMany = [...chosen, 'Free'];
  await assert.rejects(store.createActivity({ ...details, categories: tooMany }));
  await assert.rejects(store.updateActivity(created.id, { categories: tooMany }, created.updated_at));
  await assert.rejects(store.createActivity({ ...details, categories: ['x'.repeat(MAX_CATEGORY_LENGTH + 1)] }));
});

test('notification preferences round-trip discovery and historical custom tags in canonical order', async () => {
  const store = await demo();
  const saved = await store.setNotificationPreferences(preferences(['mma', 'Free', 'Barre']));
  assert.deepEqual(saved.activity_categories, ['Free', 'Barre', 'mma']);
  const reloaded = await reloadDemo();
  assert.deepEqual((await reloaded.getNotificationPreferences()).activity_categories, saved.activity_categories);
  const selection = DISCOVERY_CATEGORIES.slice(0, 500);
  const all = await reloaded.setNotificationPreferences(preferences(selection));
  assert.deepEqual(all.activity_categories, canonicalizeCategories(selection));
  assert.ok(all.activity_categories.includes('MMA'));
  await reloaded.setNotificationPreferences(preferences([]));
  assert.deepEqual((await reloaded.getNotificationPreferences()).activity_categories, []);
});

test('notification preferences accept 500 valid custom tags and reject excess or malformed input without mutation', async () => {
  const store = await demo();
  const chosen = Array.from({ length: 500 }, (_, index) => `Custom interest ${String(index).padStart(3, '0')}`);
  const saved = await store.setNotificationPreferences(preferences(chosen));
  assert.equal(saved.activity_categories.length, 500);
  for (const invalid of [[...chosen, 'One more'], ['#invalid'], [''], ['x'.repeat(31)], ['mma', 'MMA'], [null]]) {
    await assert.rejects(store.setNotificationPreferences(preferences(invalid)));
    assert.deepEqual((await store.getNotificationPreferences()).activity_categories, saved.activity_categories);
  }
  await assert.rejects(store.setNotificationPreferences({ ...preferences(['MMA']), enabled: 'yes' }));
});
