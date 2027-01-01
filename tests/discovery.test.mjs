import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesActivityCategories, searchCategories } from '../public/js/categories.js';
import { DISCOVERY_INTERESTS, clearDiscoveryInterests, discoveryInterestForCategory, getDiscoveryBrowseCategories, getDiscoveryCategorySuggestions, isDiscoveryCategorySelected, isDiscoveryInterestSelected, isDiscoveryModifier, matchesDiscoveryFilters, matchesDiscoveryInterest, toggleDiscoveryCategory, toggleDiscoveryInterest } from '../public/js/discovery.js';
import { HIDDEN_CATEGORIES } from '../public/js/constants.js';
import { HELP_REQUEST_TAG } from '../public/js/activity-intent.js';

const rows = [
  { id: 'games', categories: ['Board games', 'Free', 'Beginner'] },
  { id: 'music', categories: ['Songwriting', 'Free', 'All levels'] },
  { id: 'outdoor-paid', categories: ['Hiking', 'Fee', 'Beginner'] },
  { id: 'outdoor-free', categories: ['Hiking', 'Free', 'Beginner'] },
  { id: 'yoga', categories: ['Yoga', 'Fee', 'All levels'] },
  { id: 'unknown-cost', categories: ['Dog walk'] },
  { id: 'help', categories: ['Moving help', HELP_REQUEST_TAG] },
];
const ids = selection => rows.filter(a => matchesDiscoveryFilters(a, selection)).map(a => a.id);

test('all discovery interest keys are unique and broad categories map separately from modifiers', () => {
  assert.equal(new Set(DISCOVERY_INTERESTS.map(i => i.key)).size, DISCOVERY_INTERESTS.length);
  assert.equal(discoveryInterestForCategory('Physical activity'), 'sports');
  assert.equal(discoveryInterestForCategory('Free'), null);
  for (const category of ['Free', 'Fee', 'Beginner', 'Pair', 'Relaxed', HELP_REQUEST_TAG]) assert.equal(isDiscoveryModifier(category), true);
  for (const category of ['Music', 'Outdoors', 'Board games']) assert.equal(isDiscoveryModifier(category), false);
});

test('browsing adds dictionary details in stable order without hidden tags, modifiers or repeated main pills', () => {
  const categories = getDiscoveryBrowseCategories();
  assert.ok(categories.length > 300, 'the strip must not be limited to the main interests');
  for (const category of ['Swimming', 'Dog walk', 'Board games', 'Songwriting', 'HYROX', 'Reformer Pilates', 'Workshop', 'Moving help']) {
    assert.ok(categories.includes(category), category);
  }
  for (const category of [...HIDDEN_CATEGORIES, ...DISCOVERY_INTERESTS.map(interest => interest.label), 'Sport', 'Physical activity', 'Animals / Pets', 'Free', 'Fee', 'Beginner', 'Pair', 'Relaxed', HELP_REQUEST_TAG]) {
    assert.equal(categories.includes(category), false, category);
  }
  assert.equal(new Set(categories.map(category => category.toLowerCase())).size, categories.length);
  assert.deepEqual(categories.slice(0, 4), ['Walk', 'Phone Call', 'Drink / Coffee', 'Other']);
  assert.deepEqual(categories, getDiscoveryBrowseCategories());
  assert.ok(categories.indexOf('Swimming') < categories.indexOf('Songwriting'));
});

test('same-label Music and Movies filters stay selected and removable through their main interest pills', () => {
  const interests = new Set(['music']);
  const categories = new Set([' Music ', 'movies', 'Songwriting', 'Movie marathon', 'Free']);
  assert.equal(isDiscoveryInterestSelected('music', interests, categories), true);
  assert.equal(isDiscoveryInterestSelected('movies', interests, categories), true);
  toggleDiscoveryInterest('music', interests, categories);
  toggleDiscoveryInterest('movies', interests, categories);
  assert.deepEqual([...interests], []);
  assert.deepEqual([...categories], ['Songwriting', 'Movie marathon', 'Free']);
  assert.equal(isDiscoveryInterestSelected('music', interests, categories), false);
  assert.equal(isDiscoveryInterestSelected('movies', interests, categories), false);
});

test('same-label dictionary toggles preserve exact-tag matching on add and remove an existing broad choice', () => {
  const interests = new Set();
  const categories = new Set(['Free']);
  toggleDiscoveryCategory('Music', interests, categories);
  assert.deepEqual([...interests], []);
  assert.deepEqual([...categories], ['Free', 'Music']);
  assert.equal(matchesDiscoveryFilters({ categories: ['Songwriting', 'Free'] }, { interests, categories }), false);
  assert.equal(matchesDiscoveryFilters({ categories: ['Music', 'Free'] }, { interests, categories }), true);
  toggleDiscoveryCategory('music', interests, categories);
  interests.add('music');
  assert.equal(isDiscoveryCategorySelected('Music', interests, categories), true);
  assert.equal(getDiscoveryCategorySuggestions('music', interests, categories).includes('Music'), false);
  toggleDiscoveryCategory('Music', interests, categories);
  assert.deepEqual([...interests], []);
  assert.deepEqual([...categories], ['Free']);
});

test('dictionary selection recognizes broad aliases and exact categories regardless of case', () => {
  const interests = new Set(['outdoors']);
  const categories = new Set(['Physical activity', ' sWiMmInG ', 'Free']);
  assert.equal(isDiscoveryCategorySelected('Outdoors', interests, categories), true);
  assert.equal(isDiscoveryCategorySelected(' sport ', interests, categories), true);
  assert.equal(isDiscoveryCategorySelected('Swimming', interests, categories), true);
  assert.equal(isDiscoveryCategorySelected('Wild swimming', interests, categories), false);
  assert.equal(isDiscoveryCategorySelected('Yoga', interests, categories), false);
});

test('dictionary toggles remove all casing variants in place and keep unrelated types and modifiers', () => {
  const interests = new Set(['outdoors']);
  const categories = new Set(['swimming', ' Swimming ', 'Wild swimming', 'Free', 'Beginner']);
  const retained = { interests, categories };
  toggleDiscoveryCategory('Swimming', interests, categories);
  assert.deepEqual([...retained.interests], ['outdoors']);
  assert.deepEqual([...retained.categories], ['Wild swimming', 'Free', 'Beginner']);
  assert.equal(isDiscoveryCategorySelected('swimming', interests, categories), false);
  toggleDiscoveryCategory(' Swimming ', interests, categories);
  assert.deepEqual([...retained.categories], ['Wild swimming', 'Free', 'Beginner', 'Swimming']);
  assert.equal(isDiscoveryCategorySelected('swimming', interests, categories), true);
});

test('dictionary broad toggles clear equivalent row and filter representations without losing other choices', () => {
  const interests = new Set(['sports', 'music']);
  const categories = new Set(['Physical activity', ' sport ', 'Yoga', 'Free']);
  toggleDiscoveryCategory('Sport', interests, categories);
  assert.deepEqual([...interests], ['music']);
  assert.deepEqual([...categories], ['Yoga', 'Free']);
  assert.equal(isDiscoveryCategorySelected('Physical activity', interests, categories), false);
  toggleDiscoveryCategory('Physical activity', interests, categories);
  assert.deepEqual([...interests], ['music', 'sports']);
  assert.deepEqual([...categories], ['Yoga', 'Free']);
  assert.equal(isDiscoveryCategorySelected('Sport', interests, categories), true);
});

test('dictionary selections keep type alternatives while requiring every selected modifier', () => {
  const interests = new Set();
  const categories = new Set(['Free', 'Beginner']);
  toggleDiscoveryCategory('Board games', interests, categories);
  toggleDiscoveryCategory('Songwriting', interests, categories);
  assert.deepEqual(ids({ interests, categories }), ['games']);
  categories.delete('Beginner');
  assert.deepEqual(ids({ interests, categories }), ['games', 'music']);
  toggleDiscoveryCategory('Outdoors', interests, categories);
  assert.deepEqual(ids({ interests, categories }), [], 'a broad interest narrows the selected specific activities');
  toggleDiscoveryCategory('board games', interests, categories);
  assert.deepEqual(ids({ interests, categories }), []);
  toggleDiscoveryCategory('Outdoors', interests, categories);
  assert.deepEqual(ids({ interests, categories }), ['music']);
  assert.ok(categories.has('Free'));
});

test('a broad category selected through Filters can be removed from the interest row', () => {
  const interests = new Set();
  const categories = new Set(['Outdoors', 'Free', 'Beginner']);
  assert.equal(isDiscoveryInterestSelected('outdoors', interests, categories), true);
  assert.equal(isDiscoveryInterestSelected('games', interests, categories), false);
  assert.deepEqual(ids({ interests, categories }), ['outdoor-free']);

  toggleDiscoveryInterest('outdoors', interests, categories);

  assert.equal(isDiscoveryInterestSelected('outdoors', interests, categories), false);
  assert.deepEqual([...interests], []);
  assert.deepEqual([...categories], ['Free', 'Beginner']);
  assert.deepEqual(ids({ interests, categories }), ['games', 'outdoor-free']);
});

test('toggling twice restores the original selection without replacing either Set', () => {
  const interests = new Set(['games']);
  const categories = new Set(['Songwriting', 'Free']);
  const retained = { interests, categories };

  toggleDiscoveryInterest('movies', interests, categories);
  assert.equal(isDiscoveryInterestSelected('movies', retained.interests, retained.categories), true);
  assert.deepEqual([...retained.interests], ['games', 'movies']);
  toggleDiscoveryInterest('movies', interests, categories);

  assert.equal(isDiscoveryInterestSelected('movies', interests, categories), false);
  assert.deepEqual([...retained.interests], ['games']);
  assert.deepEqual([...retained.categories], ['Songwriting', 'Free']);
});

test('toggling off removes equivalent broad aliases but retains unrelated interests, types and modifiers', () => {
  const interests = new Set(['sports', 'music']);
  const categories = new Set(['Physical activity', ' sport ', 'Yoga', 'Outdoors', 'Free', 'Beginner']);

  toggleDiscoveryInterest('sports', interests, categories);

  assert.equal(isDiscoveryInterestSelected('sports', interests, categories), false);
  assert.equal(isDiscoveryInterestSelected('outdoors', interests, categories), true);
  assert.equal(isDiscoveryInterestSelected('music', interests, categories), true);
  assert.deepEqual([...interests], ['music']);
  assert.deepEqual([...categories], ['Yoga', 'Outdoors', 'Free', 'Beginner']);
});

test('All clears all types in place while keeping every selected modifier', () => {
  const interests = new Set(['outdoors', 'help', 'games']);
  const kept = ['Free', 'Beginner', 'Pair', 'Relaxed', HELP_REQUEST_TAG];
  const categories = new Set(['Outdoors', 'Board games', 'Help', ...kept]);
  const retained = { interests, categories };

  clearDiscoveryInterests(interests, categories);

  assert.deepEqual([...retained.interests], []);
  assert.deepEqual([...retained.categories], kept);
  assert.equal(DISCOVERY_INTERESTS.some(({ key }) => isDiscoveryInterestSelected(key, interests, categories)), false);
  assert.equal(matchesDiscoveryFilters({ categories: [...kept, 'Moving help'] }, retained), true);
  assert.equal(matchesDiscoveryFilters({ categories: kept.filter(category => category !== 'Free') }, retained), false);
  clearDiscoveryInterests(interests, categories);
  assert.deepEqual([...retained.categories], kept);
});

test('row toggles keep activity types OR-matched and modifiers AND-matched', () => {
  const interests = new Set();
  const categories = new Set(['Free', 'Beginner']);

  toggleDiscoveryInterest('games', interests, categories);
  toggleDiscoveryInterest('music', interests, categories);
  toggleDiscoveryInterest('outdoors', interests, categories);
  assert.deepEqual(ids({ interests, categories }), ['games', 'outdoor-free']);

  toggleDiscoveryInterest('games', interests, categories);
  assert.deepEqual(ids({ interests, categories }), ['outdoor-free']);
  categories.delete('Beginner');
  assert.deepEqual(ids({ interests, categories }), ['music', 'outdoor-free']);
});

test('category suggestions reuse dictionary names and aliases after trimming the query', () => {
  const interests = new Set();
  const categories = new Set();
  assert.deepEqual(getDiscoveryCategorySuggestions('  swimming  ', interests, categories), ['Swimming', 'Wild swimming']);
  assert.deepEqual(getDiscoveryCategorySuggestions('svømming', interests, categories), ['Swimming']);
  assert.deepEqual(getDiscoveryCategorySuggestions('a made-up activity tag', interests, categories), []);
});

test('category suggestions exclude selected names and equivalent broad filters without changing selection', () => {
  const interests = new Set(['sports', 'outdoors']);
  const categories = new Set([' sWiMmInG ', 'Free']);
  assert.deepEqual(getDiscoveryCategorySuggestions('swimming', interests, categories), ['Wild swimming']);
  assert.deepEqual(getDiscoveryCategorySuggestions('physical activity', interests, categories), []);
  assert.deepEqual(getDiscoveryCategorySuggestions('outdoors', interests, categories), []);
  assert.equal(getDiscoveryCategorySuggestions('sports', interests, categories).includes('Sport'), false);
  assert.deepEqual(getDiscoveryCategorySuggestions('sport', new Set(), new Set(['Physical activity'])).includes('Sport'), false);
  assert.deepEqual([...interests], ['sports', 'outdoors']);
  assert.deepEqual([...categories], [' sWiMmInG ', 'Free']);
});

test('category suggestions stay empty for blank input and cap results after selected exclusions', () => {
  const interests = new Set();
  const matches = searchCategories('a');
  const categories = new Set(matches.slice(0, 3));
  for (const query of ['', '   ', null, undefined]) {
    assert.deepEqual(getDiscoveryCategorySuggestions(query, interests, categories), []);
  }
  assert.ok(matches.length > 11);
  assert.deepEqual(getDiscoveryCategorySuggestions('a', interests, categories), matches.slice(3, 11));
  assert.deepEqual(getDiscoveryCategorySuggestions('a', interests, categories, 3), matches.slice(3, 6));
  assert.deepEqual(getDiscoveryCategorySuggestions('a', interests, categories, 20), matches.slice(3, 11));
  assert.deepEqual(getDiscoveryCategorySuggestions('a', interests, categories, 0), []);
});

test('groups and specific types each use OR, intersect with one another, and still require every modifier', () => {
  assert.deepEqual(ids({ interests: ['games', 'music'] }), ['games', 'music']);
  assert.deepEqual(ids({ interests: ['games'], categories: ['Songwriting'] }), []);
  assert.deepEqual(ids({ interests: ['games', 'music'], categories: ['Songwriting'] }), ['music']);
  assert.deepEqual(ids({ categories: ['Board games', 'Songwriting', 'Free'] }), ['games', 'music']);
  assert.deepEqual(ids({ interests: ['games', 'music'], categories: ['Free', 'Beginner'] }), ['games']);
  assert.deepEqual(ids({ interests: ['outdoors'], categories: ['Free'] }), ['outdoor-free']);
  assert.deepEqual(ids({ categories: ['Outdoors', 'Free', 'Beginner'] }), ['outdoor-free']);
  assert.deepEqual(ids({ categories: ['Free', 'Fee'] }), []);
  assert.deepEqual(ids({ interests: ['not-a-real-interest'] }), []);
});

test('Games does not mean every indoor activity and unknown costs never imply Free', () => {
  assert.equal(matchesDiscoveryInterest({ categories: ['Meditation'] }, 'games'), false);
  assert.equal(matchesDiscoveryInterest({ categories: ['Bridge'] }, 'games'), true);
  assert.equal(matchesDiscoveryInterest({ categories: ['LARP'] }, 'games'), true);
  assert.equal(matchesDiscoveryInterest({ categories: ['Drink / Coffee'] }, 'social'), true);
  assert.equal(matchesDiscoveryInterest({ categories: ['Reformer Pilates'] }, 'sports'), true);
  assert.equal(matchesDiscoveryInterest({ categories: ['Pair'] }, 'help'), false);
  assert.equal(matchesDiscoveryFilters({ categories: ['Dog walk'] }, { interests: ['outdoors'], categories: ['Free'] }), false);
  assert.equal(matchesDiscoveryFilters({ categories: ['Free'] }, { interests: ['outdoors'] }), false);
});

test('Help requests narrow by explicit intent and do not infer price or change legacy matching', () => {
  assert.deepEqual(ids({ interests: ['help'], categories: [HELP_REQUEST_TAG] }), ['help']);
  assert.deepEqual(ids({ interests: ['help'], categories: [HELP_REQUEST_TAG, 'Free'] }), []);
  assert.equal(matchesDiscoveryFilters({ categories: ['Moving help'] }, { categories: [HELP_REQUEST_TAG] }), false);
  assert.equal(matchesActivityCategories({ categories: ['Music'] }, ['Music', 'Board games']), false);
});


test('Outdoors plus Mountain biking excludes unrelated outdoor plans rather than widening to all outdoors', () => {
  const plans = [
    { id: 'mountain-bike-free', categories: ['Mountain biking', 'Free', 'Beginner'] },
    { id: 'mountain-bike-paid', categories: ['Mountain biking', 'Fee', 'Beginner'] },
    { id: 'road-trip', categories: ['Road trip'] },
    { id: 'trail-run', categories: ['Trail running'] },
    { id: 'garden-walk', categories: ['Walk', 'Outdoors'] },
    { id: 'street-soccer', categories: ['Football', 'Outdoors'] },
    { id: 'cowork-coffee', categories: ['Work together', 'Coffee walk'] },
    { id: 'cycling', categories: ['Cycling', 'Free'] },
  ];
  const matching = selection => plans.filter(plan => matchesDiscoveryFilters(plan, selection)).map(plan => plan.id);
  assert.deepEqual(matching({ interests: ['outdoors'], categories: ['Mountain biking'] }), ['mountain-bike-free', 'mountain-bike-paid']);
  assert.deepEqual(matching({ categories: [' oUtDoOrS ', ' mountain biking ', 'Free', 'Beginner'] }), ['mountain-bike-free']);
  assert.deepEqual(matching({ interests: ['outdoors', 'sports'], categories: ['Mountain biking', 'Trail running'] }), ['mountain-bike-free', 'mountain-bike-paid', 'trail-run']);
  assert.deepEqual(matching({ interests: ['outdoors'], categories: ['Mountain biking', 'Free', 'Advanced'] }), []);
});

test('removing the specific activity broadens back to its selected groups without losing modifiers', () => {
  const interests = new Set(['outdoors']);
  const categories = new Set(['Mountain biking', 'Free']);
  const biking = { categories: ['Mountain biking', 'Free'] };
  const hiking = { categories: ['Hiking', 'Free'] };
  const paidHiking = { categories: ['Hiking', 'Fee'] };
  assert.equal(matchesDiscoveryFilters(biking, { interests, categories }), true);
  assert.equal(matchesDiscoveryFilters(hiking, { interests, categories }), false);
  toggleDiscoveryCategory('mountain biking', interests, categories);
  assert.deepEqual([...categories], ['Free']);
  assert.equal(matchesDiscoveryFilters(biking, { interests, categories }), true);
  assert.equal(matchesDiscoveryFilters(hiking, { interests, categories }), true);
  assert.equal(matchesDiscoveryFilters(paidHiking, { interests, categories }), false);
});
