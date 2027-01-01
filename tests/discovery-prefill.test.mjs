import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDiscoveryCreateParams, discoveryCardCategory, discoveryCreateLabel } from '../public/js/ui/explore.js';
import { HELP_REQUEST_TAG } from '../public/js/activity-intent.js';
import { defaultMeetupSlot } from '../public/js/activity-order.js';

test('empty-state creation retains an interest together with every selected modifier', () => {
  for (const [interest, category] of [['outdoors', 'Outdoors'], ['help', 'Help']]) {
    const selection = { interests: new Set([interest]), categories: new Set(['Free', 'Beginner']) };
    const params = buildDiscoveryCreateParams(selection);
    assert.deepEqual(new Set(params.prefillCategories), new Set([category, 'Free', 'Beginner']));
    assert.match(discoveryCreateLabel(selection), new RegExp(category));
    assert.doesNotMatch(discoveryCreateLabel(selection), /Free|Beginner/);
    assert.equal(params.prefillCategories.includes(HELP_REQUEST_TAG), false, 'a Help shortcut does not imply a request');
  }
});

test('multiple shortcuts merge with types and exact search categories without duplicate tags', () => {
  const params = buildDiscoveryCreateParams({
    interests: ['outdoors', 'games'], categories: ['Outdoors', 'Free', 'Board games'], search: 'Board games',
  });
  assert.deepEqual(new Set(params.prefillCategories), new Set(['Outdoors', 'Free', 'Board games']));
  assert.equal(params.prefillCategories.length, 3);
  assert.equal(params.prefillTitle, undefined);
  assert.deepEqual(buildDiscoveryCreateParams({ search: 'An easy afternoon', categories: ['Free'] }), {
    prefillTitle: 'An easy afternoon', prefillCategories: ['Free'],
  });
});

test('the category limit rejects the whole prefill without dropping or mutating selected tags', () => {
  const categories = Array.from({ length: 12 }, (_, index) => `Custom ${index + 1}`);
  assert.equal(buildDiscoveryCreateParams({ categories }).prefillCategories.length, 12);
  assert.throws(() => buildDiscoveryCreateParams({ interests: ['outdoors'], categories }), /13 categories.*up to 12/);
  assert.equal(categories.length, 12);
});

test('explicit request intent survives prefill and cost alone never becomes the create label', () => {
  const categories = ['Moving help', HELP_REQUEST_TAG, 'Free'];
  assert.deepEqual(new Set(buildDiscoveryCreateParams({ interests: ['help'], categories }).prefillCategories), new Set([...categories, 'Help']));
  assert.equal(discoveryCreateLabel({ categories: ['Free', 'Beginner'] }), '+ Create activity');
  assert.equal(discoveryCreateLabel({ categories: ['Free', 'Moving help'] }), '+ Create: Moving help');
});

test('card summaries prefer a real activity type over Other and required modifiers', () => {
  assert.equal(discoveryCardCategory(['Other', 'Moving help', 'Free']), 'Moving help');
  assert.equal(discoveryCardCategory(['Other', 'Free']), 'Other');
  assert.equal(discoveryCardCategory(['Free', 'Beginner']), '');
});

test('Tomorrow carries the chosen categories into a flexible plan on the next local day', t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2027, 0, 31, 18, 30).getTime() });
  const params = buildDiscoveryCreateParams({ selectedDate: 'TOMORROW', categories: ['Swimming', 'Free'] });
  assert.deepEqual(params, {
    prefillCategories: ['Swimming', 'Free'],
    prefillDate: '2027-02-01',
    prefillFlexWindow: 'day',
  });
});

test('Today stays flexible today even when the default exact slot has rolled into tomorrow', t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2027, 0, 1, 23, 45).getTime() });
  assert.equal(defaultMeetupSlot().date, '2027-01-02', 'the late-night regression is exercised');
  assert.deepEqual(buildDiscoveryCreateParams({ selectedDate: 'TODAY' }), { prefillFlexWindow: 'today' });
});

test('broad date filters retain their flexible window without inventing a meeting day or clock time', () => {
  const dates = { today: '2027-01-29', tomorrow: '2027-01-30' };
  for (const [selectedDate, prefillFlexWindow] of [['WEEKEND', 'weekend'], ['WEEK', 'week'], ['MONTH', 'month']]) {
    assert.deepEqual(buildDiscoveryCreateParams({ selectedDate }, dates), { prefillFlexWindow });
  }
  assert.deepEqual(buildDiscoveryCreateParams({ selectedDate: 'ALL' }, dates), {});
});

test('specific dates retain valid current or future days but ignore stale and impossible dates', () => {
  const dates = { today: '2027-01-01', tomorrow: '2027-01-02' };
  for (const selectedDate of ['2027-01-01', '2027-05-18', '2028-02-29']) {
    assert.deepEqual(buildDiscoveryCreateParams({ selectedDate }, dates), {
      prefillDate: selectedDate,
      prefillFlexWindow: 'day',
    });
  }
  for (const selectedDate of ['2026-12-31', '2027-02-29', '2027-04-31', '2027-13-01', '2027-00-10', '2027-01-00', '2027-1-2', 'not-a-date']) {
    assert.deepEqual(buildDiscoveryCreateParams({ selectedDate }, dates), {}, selectedDate);
  }
});

test('browsing location and saved filters never become a public meeting place in a new draft', () => {
  const params = buildDiscoveryCreateParams({
    categories: ['Movies'], selectedDate: 'TOMORROW', savedOnly: true,
    effectiveCity: 'Oslo', areaFilter: { lat: 59.91, lng: 10.75, source: 'gps', radiusKm: 3 },
    prefillPin: { lat: 59.91, lng: 10.75 }, meeting_spot: 'Private test address',
  }, { today: '2027-01-01', tomorrow: '2027-01-02' });
  assert.deepEqual(params, {
    prefillCategories: ['Movies'], prefillDate: '2027-01-02', prefillFlexWindow: 'day',
  });
});
