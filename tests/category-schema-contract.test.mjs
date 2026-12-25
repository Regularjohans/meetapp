import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CATEGORIES, MAX_ACTIVITY_CATEGORIES, MAX_CATEGORY_LENGTH } from '../public/js/constants.js';

const directory = new URL('../supabase/migrations/', import.meta.url);
const filename = readdirSync(directory).filter(name => /_(?:hybrid_categories_and_help_tags|expand_categories_to_200)\.sql$/.test(name)).sort().at(-1);
const migration = readFileSync(new URL(filename, directory), 'utf8');

test('SQL hybrid canonicalizer agrees with the client taxonomy, order, and phone-call cleanup', () => {
  const lists = [...migration.matchAll(/array\[\s*('Walk'[\s\S]*?)\]/g)]
    .map(match => [...match[1].matchAll(/'((?:''|[^'])*)'/g)].map(item => item[1].replaceAll("''", "'")));
  assert.equal(lists.length, 1, 'Expected the canonical predefined array in canonical_activity_categories');
  assert.deepEqual(lists[0], CATEGORIES);
  assert.deepEqual(CATEGORIES.slice(0, 7), ['Walk', 'Phone Call', 'Sport', 'Music', 'Humane Help', 'Drink / Coffee', 'Other']);
  assert.equal(new Set(CATEGORIES).size, CATEGORIES.length);
  const fnMatch = migration.match(/create or replace function private\.sync_activity_categories\(\)[\s\S]*?\$\$;/);
  assert.ok(fnMatch, 'Expected sync_activity_categories function definition');
  assert.equal(fnMatch[0].includes('is_phone_call'), false, 'sync_activity_categories must not coerce is_phone_call');
});

test('SQL insert/update checks use the client category count and length limits', () => {
  const limits = [...migration.matchAll(/cardinality\((?:new\.)?categories\)\s+(?:not\s+)?between 1 and (\d+)/g)]
    .map(match => Number(match[1]));
  assert.ok(limits.length >= 2, 'Expected table and trigger category count limits');
  assert.ok(limits.every(limit => limit === MAX_ACTIVITY_CATEGORIES));
  const lengths = [...migration.matchAll(/char_length\([\s\S]*?\)\s+(?:not\s+)?between 1 and (\d+)/g)]
    .map(match => Number(match[1]));
  assert.ok(lengths.length >= 2, 'Expected category length limits');
  assert.ok(lengths.every(len => len === MAX_CATEGORY_LENGTH));
});
