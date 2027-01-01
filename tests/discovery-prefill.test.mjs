import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDiscoveryCreateParams, discoveryCardCategory, discoveryCreateLabel } from '../public/js/ui/explore.js';
import { HELP_REQUEST_TAG } from '../public/js/activity-intent.js';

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
