import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('bottom navigation orders tabs as Activities -> Meetups -> Posts', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const exploreIdx = html.indexOf('data-tab="explore"');
  const activeIdx = html.indexOf('data-tab="active"');
  const feedIdx = html.indexOf('data-tab="feed"');
  assert.ok(exploreIdx > -1 && activeIdx > -1 && feedIdx > -1);
  assert.ok(exploreIdx < activeIdx && activeIdx < feedIdx);
});

test('meetup cards show meeting instructions, collapsed update badges, and clear cancel/leave labels without historyCard bug', async () => {
  const src = await readFile(new URL('../public/js/ui/active.js', import.meta.url), 'utf8');
  assert.match(src, /class="meetup-instructions"/);
  assert.match(src, /data-comment-badge="/);
  assert.match(src, /Cancel activity/);
  assert.match(src, /Leave meetup/);
  const historyFn = src.slice(src.indexOf('function historyCard('));
  assert.doesNotMatch(historyFn, /!past\s*\?/);
});

test('comment notifications populate collapsed meetup update badges', async () => {
  const src = await readFile(new URL('../public/js/comment-notifications.js', import.meta.url), 'utf8');
  assert.match(src, /\[data-comment-badge\]/);
  assert.match(src, /1 update/);
});
