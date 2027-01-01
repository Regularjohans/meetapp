import test from 'node:test';
import assert from 'node:assert/strict';
import { HIDDEN_CATEGORIES, MAX_CATEGORY_LENGTH } from '../public/js/constants.js';
import { HELP_REQUEST_TAG } from '../public/js/activity-intent.js';
import { getCreateCategoryChoices } from '../public/js/ui/create-category-input.js';

const values = choices => choices.map(choice => choice.value);

test('Create search stays empty until typed and uses the existing category dictionary and aliases', () => {
  for (const query of ['', '   ', null, undefined]) assert.deepEqual(getCreateCategoryChoices(query), []);
  for (const [query, category] of [['  TENNIS  ', 'Tennis'], ['svømming', 'Swimming'], ['badstue', 'Sauna'], ['paid', 'Fee'], ['beginner', 'Beginner']]) {
    const choices = getCreateCategoryChoices(query);
    assert.ok(choices.some(choice => choice.value === category && !choice.custom), `${query} should offer ${category}`);
  }
});

test('selected choices disappear case-insensitively without changing the selected Set', () => {
  const selected = new Set(['Swimming', 'tennis', 'Free', 'Kite sketching crew']);
  const before = [...selected];
  assert.ok(!values(getCreateCategoryChoices('swimming', selected)).includes('Swimming'));
  assert.ok(values(getCreateCategoryChoices('swimming', selected)).includes('Wild swimming'));
  assert.ok(!values(getCreateCategoryChoices('TENNIS', selected)).some(value => value.toLowerCase() === 'tennis'));
  assert.ok(!getCreateCategoryChoices('KITE SKETCHING CREW', selected).some(choice => choice.custom));
  assert.deepEqual([...selected], before);
});

test('custom suggestions normalize spaces and leading hashes without duplicating predefined choices', () => {
  for (const query of ['  Kite   sketching crew  ', '## Kite sketching crew']) {
    const custom = getCreateCategoryChoices(query).filter(choice => choice.custom);
    assert.deepEqual(values(custom), ['Kite sketching crew']);
  }
  const known = getCreateCategoryChoices('tennis');
  assert.ok(values(known).includes('Tennis'));
  assert.ok(!known.some(choice => choice.custom && choice.value.toLowerCase() === 'tennis'));
});

test('custom suggestions enforce the category length and reject embedded hashes and control characters', () => {
  const maximum = 'x'.repeat(MAX_CATEGORY_LENGTH);
  assert.ok(getCreateCategoryChoices(maximum).some(choice => choice.custom && choice.value === maximum));
  for (const query of [maximum + 'x', 'Kite#sketching', 'Kite\u0000sketching', '###']) {
    assert.ok(!getCreateCategoryChoices(query).some(choice => choice.custom), JSON.stringify(query));
  }
});

test('hidden categories cannot return through either dictionary search or the custom fallback', () => {
  for (const hidden of HIDDEN_CATEGORIES) {
    for (const query of [hidden, hidden.toUpperCase(), `## ${hidden}`]) {
      assert.ok(!values(getCreateCategoryChoices(query)).some(value => value.toLowerCase() === hidden.toLowerCase()), query);
    }
  }
});

test('the reserved help marker is an intent choice rather than an ordinary or custom category', () => {
  for (const query of ['Looking for help', '  looking FOR help  ', '## Looking for help']) {
    const choices = getCreateCategoryChoices(query);
    assert.equal(choices.length, 1);
    assert.equal(choices[0].value, HELP_REQUEST_TAG);
    assert.equal(choices[0].intent, true);
    assert.equal(choices[0].custom, false);
  }
});

test('suggestions respect the display cap and reserve room for a valid custom choice', () => {
  const choices = getCreateCategoryChoices('a');
  assert.equal(choices.length, 8);
  assert.equal(choices.filter(choice => choice.custom).length, 1);
  assert.equal(choices.at(-1).value, 'a');
  const limited = getCreateCategoryChoices('a', new Set(), { limit: 3 });
  assert.equal(limited.length, 3);
  assert.equal(limited.at(-1).value, 'a');
  assert.deepEqual(getCreateCategoryChoices('a', new Set(), { limit: 0 }), []);
});
