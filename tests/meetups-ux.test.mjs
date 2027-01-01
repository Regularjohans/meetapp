import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildHostAgainParams, renderActivityOwnerActions } from '../public/js/ui/activity-actions.js';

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
  const ownerActions = renderActivityOwnerActions({ id: 'plan', creator_id: 'host', status: 'open', categories: ['Running'] }, 'host');
  assert.match(ownerActions, /data-delete-activity="plan"[^>]*>Cancel activity</);
  assert.match(src, /Leave meetup/);
  const historyFn = src.slice(src.indexOf('function historyCard('));
  assert.doesNotMatch(historyFn, /!past\s*\?/);
});

test('comment notifications populate collapsed meetup update badges', async () => {
  const src = await readFile(new URL('../public/js/comment-notifications.js', import.meta.url), 'utf8');
  assert.match(src, /\[data-comment-badge\]/);
  assert.match(src, /1 update/);
});

test('buildHostAgainParams preserves flexible windows without copying sentinel times', () => {
  const now = new Date(2026, 11, 30, 18, 0, 0);
  const wknd = buildHostAgainParams({ title: 'Brunch', activity_date: '2026-12-27', start_time: '23:56:00', end_time: '23:59:00' }, now);
  assert.equal(wknd.prefillFlexWindow, 'weekend');
  assert.equal(wknd.prefillStart, undefined);

  const week = buildHostAgainParams({ title: 'Run', activity_date: '2026-12-28', start_time: '23:57:00', end_time: '23:59:00' }, now);
  assert.equal(week.prefillFlexWindow, 'week');
  assert.equal(week.prefillStart, undefined);

  const day = buildHostAgainParams({ title: 'Coffee', activity_date: '2026-12-29', start_time: '23:58:00', end_time: '23:59:00' }, now);
  assert.equal(day.prefillFlexWindow, 'day');
  assert.equal(day.prefillDate, '2026-12-31');
  assert.equal(day.prefillStart, undefined);
});

test('past meetups use subtle upbeat Run it again nudge instead of old Host again button', async () => {
  const src = await readFile(new URL('../public/js/ui/active.js', import.meta.url), 'utf8');
  assert.match(src, /class="host-again-nudge"/);
  assert.match(src, /Run it again →/);
  assert.doesNotMatch(src, /<span>Host again<\/span>/);
});

test('create activity form offers Next week quick-pick and honors prefillFlexWindow', async () => {
  const src = await readFile(new URL('../public/js/ui/post.js', import.meta.url), 'utf8');
  assert.match(src, /Next week/);
  assert.match(src, /ctx\.params\?\.prefillFlexWindow/);
});

