import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesActivityCategories } from '../public/js/categories.js';
import { DISCOVERY_INTERESTS, PINNED_DISCOVERY_KEYS, discoveryInterestForCategory, isDiscoveryModifier, matchesDiscoveryFilters, matchesDiscoveryInterest } from '../public/js/discovery.js';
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

test('pinned discovery choices are stable and all interest keys are unique', () => {
  assert.deepEqual(PINNED_DISCOVERY_KEYS, ['outdoors', 'social', 'sports', 'games']);
  assert.equal(new Set(DISCOVERY_INTERESTS.map(i => i.key)).size, DISCOVERY_INTERESTS.length);
  assert.equal(discoveryInterestForCategory('Physical activity'), 'sports');
  assert.equal(discoveryInterestForCategory('Free'), null);
  for (const category of ['Free', 'Fee', 'Beginner', 'Pair', 'Relaxed', HELP_REQUEST_TAG]) assert.equal(isDiscoveryModifier(category), true);
  for (const category of ['Music', 'Outdoors', 'Board games']) assert.equal(isDiscoveryModifier(category), false);
});

test('activity types and shortcuts form one OR pool while all modifiers remain required', () => {
  assert.deepEqual(ids({ interests: ['games', 'music'] }), ['games', 'music']);
  assert.deepEqual(ids({ interests: ['games'], categories: ['Songwriting'] }), ['games', 'music']);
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
