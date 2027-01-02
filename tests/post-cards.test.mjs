import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildPlanLikeThisParams, getPostDateTile } from '../public/js/ui/feed.js';

test('getPostDateTile formats valid dates as day over short month and falls back safely', () => {
  assert.deepEqual(getPostDateTile('2027-01-02'), { top: '2', bottom: 'Jan' });
  assert.deepEqual(getPostDateTile('2026-12-31'), { top: '31', bottom: 'Dec' });
  assert.deepEqual(getPostDateTile('2024-02-29'), { top: '29', bottom: 'Feb' });
  assert.deepEqual(getPostDateTile('2026-02-30'), { top: 'Post', bottom: '·' });
  assert.deepEqual(getPostDateTile(''), { top: 'Post', bottom: '·' });
  assert.deepEqual(getPostDateTile(null), { top: 'Post', bottom: '·' });
});

test('buildPlanLikeThisParams carries categories and optional city into Create', () => {
  assert.deepEqual(
    buildPlanLikeThisParams({ categories: ['Sauna', 'Fjord dip'], city: ' Oslo ' }),
    { from: 'feed', prefillCategories: ['Sauna', 'Fjord dip'], prefillCity: 'Oslo' },
  );
  assert.deepEqual(
    buildPlanLikeThisParams({ category: 'Walk', city: '' }),
    { from: 'feed', prefillCategories: ['Walk'] },
  );
  assert.deepEqual(buildPlanLikeThisParams({}), { from: 'feed', prefillCategories: [] });
});

test('Activity and Post cards share the compact chat-bubble icon and clean divider-free footer', async () => {
  const [feedSrc, exploreSrc, actionsSrc, discoveryCss, stylesCss] = await Promise.all([
    readFile(new URL('../public/js/ui/feed.js', import.meta.url), 'utf8'),
    readFile(new URL('../public/js/ui/explore.js', import.meta.url), 'utf8'),
    readFile(new URL('../public/js/ui/activity-actions.js', import.meta.url), 'utf8'),
    readFile(new URL('../public/discovery.css', import.meta.url), 'utf8'),
    readFile(new URL('../public/styles.css', import.meta.url), 'utf8'),
  ]);

  assert.match(actionsSrc, /export const CHAT_BUBBLE_ICON\b/);
  assert.match(feedSrc, /import \{ CHAT_BUBBLE_ICON,/);
  assert.match(feedSrc, /post-date-tile/);
  assert.match(feedSrc, /data-post-comment/);
  assert.match(feedSrc, /data-plan-like-this/);
  assert.match(exploreSrc, /renderActivityConversationLink\(a, \{ compact: true \}\)/);
  assert.match(exploreSrc, /discovery-card-footer/);
  assert.doesNotMatch(discoveryCss, /\.discovery-host-row\s*\{[^}]*border-top:\s*1px/);
  assert.match(discoveryCss, /\.discovery-card-footer\s*\{[^}]*border-top:\s*0/);
  assert.match(feedSrc, /data-stripe-count=/);
  assert.match(feedSrc, /post-extra-tag/);
  assert.match(feedSrc, /post-extra-count/);
  assert.doesNotMatch(feedSrc, /row-wrap card-tags/);
  assert.match(stylesCss, /\.conversation-card>details\.compact-card\[class\*="card-tone-"\]\{border:0;border-radius:0;box-shadow:none;margin:0\}/);
  assert.match(stylesCss, /\.post-card-shell \.post-comment-own\s*\{\s*background:\s*transparent;/);
  assert.doesNotMatch(discoveryCss, /\.discovery-view\s+\.discovery-card::before\s*\{\s*display:\s*none;\s*\}/);
  assert.doesNotMatch(stylesCss, /\.post-card-shell\s*>\s*details\.post-story-card\[class\*="card-tone-"\]::before\s*\{\s*display:\s*none;\s*\}/);
});

