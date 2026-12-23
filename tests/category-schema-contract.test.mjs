import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CATEGORIES, MAX_ACTIVITY_CATEGORIES } from '../public/js/constants.js';

const directory = new URL('../supabase/migrations/', import.meta.url);
const filename = readdirSync(directory).filter(name => /_(?:expand(?:_more)?_activity_categories|add_animal_and_help_categories)\.sql$/.test(name)).sort().at(-1);
const migration = readFileSync(new URL(filename, directory), 'utf8');

test('SQL category constraints and canonicalizers agree with the client taxonomy and order', () => {
  const lists = [...migration.matchAll(/array\[\s*('Walk'[\s\S]*?)\]/g)]
    .map(match => [...match[1].matchAll(/'((?:''|[^'])*)'/g)].map(item => item[1].replaceAll("''", "'")));
  assert.equal(lists.length, 4, 'Expected the primary/array constraints and two normalizers');
  for (const list of lists) assert.deepEqual(list, CATEGORIES);
  assert.deepEqual(CATEGORIES.slice(0, 7), ['Walk', 'Phone Call', 'Sport', 'Music', 'Humane Help', 'Drink / Coffee', 'Other']);
  assert.equal(new Set(CATEGORIES).size, CATEGORIES.length);
});

test('SQL insert/update checks and RPC use the client category count limit', () => {
  const limits = [...migration.matchAll(/(?:cardinality\((?:new\.)?categories\)|jsonb_array_length\(item.value\))\s+(?:not\s+)?between 1 and (\d+)/g)]
    .map(match => Number(match[1]));
  assert.ok(limits.length >= 2, 'Expected table and direct-write trigger limits');
  assert.ok(limits.every(limit => limit === MAX_ACTIVITY_CATEGORIES));
});
