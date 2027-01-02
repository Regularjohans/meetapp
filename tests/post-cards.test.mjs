import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildPlanLikeThisParams, getPostDateTile } from '../public/js/ui/feed.js';
import { getLikeHeartColor, renderPostLike } from '../public/js/ui/activity-likes.js';
import { DemoStore } from '../public/js/demo-store.js';

afterEach(() => { delete globalThis.localStorage; });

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

test('flat Post cards omit expand/collapse, show Comments label, author initial only and always-visible likes', async () => {
  const [feedSrc, exploreSrc, actionsSrc, commentsSrc, postCommentsSrc, discoveryCss, stylesCss] = await Promise.all([
    readFile(new URL('../public/js/ui/feed.js', import.meta.url), 'utf8'),
    readFile(new URL('../public/js/ui/explore.js', import.meta.url), 'utf8'),
    readFile(new URL('../public/js/ui/activity-actions.js', import.meta.url), 'utf8'),
    readFile(new URL('../public/js/ui/comments.js', import.meta.url), 'utf8'),
    readFile(new URL('../public/js/ui/post-comments.js', import.meta.url), 'utf8'),
    readFile(new URL('../public/discovery.css', import.meta.url), 'utf8'),
    readFile(new URL('../public/styles.css', import.meta.url), 'utf8'),
  ]);

  assert.match(actionsSrc, /export const CHAT_BUBBLE_ICON\b/);
  assert.match(feedSrc, /import \{ CHAT_BUBBLE_ICON,/);
  assert.match(feedSrc, /post-date-tile/);
  assert.match(feedSrc, /post-options-menu/);
  assert.match(feedSrc, /post-author-avatar/);
  assert.match(feedSrc, /<span>Comments<\/span>/);
  assert.match(feedSrc, /renderPostLike\(m\)/);
  assert.match(feedSrc, /data-post-comment/);
  assert.match(feedSrc, /data-plan-like-this/);
  assert.match(feedSrc, /data-stripe-count=/);
  assert.doesNotMatch(feedSrc, /<details class="card compact-card post-story-card/);
  assert.doesNotMatch(feedSrc, /post-date-sep/);
  assert.match(exploreSrc, /renderActivityConversationLink\(a, \{ compact: true \}\)/);
  assert.match(exploreSrc, /discovery-card-footer/);
  assert.match(commentsSrc, /getLikeHeartColor\(`acomment:/);
  assert.match(postCommentsSrc, /getLikeHeartColor\(`pcomment:/);
  assert.doesNotMatch(discoveryCss, /\.discovery-host-row\s*\{[^}]*border-top:\s*1px/);
  assert.match(discoveryCss, /\.discovery-card-footer\s*\{[^}]*border-top:\s*0/);
  assert.match(stylesCss, /\.comment-like-btn\.is-liked \.comment-heart\s*\{\s*fill:\s*var\(--like-heart-color,/);
  assert.match(stylesCss, /\.post-story-card\[class\*="card-tone-"\]::before/);
});

test('random heart colors work consistently for posts and comments and change on re-like', () => {
  const first = getLikeHeartColor('pcomment:test-1', true);
  assert.match(first, /^hsl\(\d+ 72% 32%\)$/);
  assert.equal(getLikeHeartColor('pcomment:test-1'), first);
  const second = getLikeHeartColor('pcomment:test-1', true);
  assert.notEqual(second, first);

  const html = renderPostLike({ id: 'p-1', author_name: 'Nikita', liked_by_me: true, like_count: 3 });
  assert.match(html, /data-like-post="p-1"/);
  assert.match(html, /--like-heart-color:hsl\(\d+ 72% 32%\)/);
  assert.match(html, /<span>3<\/span>/);
});

test('DemoStore.setPostLiked persists like counts and resets cleanly on deleteAccount', async () => {
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const store = new DemoStore();
  await store.init();
  const moments = await store.listPublicMoments();
  if (!moments.length) return;
  const target = moments[0];
  assert.deepEqual(await store.setPostLiked(target.id, true), { liked_by_me: true, like_count: 1 });
  assert.deepEqual(await store.setPostLiked(target.id, true), { liked_by_me: true, like_count: 1 });
  const reloaded = (await store.listPublicMoments()).find(m => m.id === target.id);
  assert.equal(reloaded.like_count, 1);
  assert.equal(reloaded.liked_by_me, true);
  assert.deepEqual(await store.setPostLiked(target.id, false), { liked_by_me: false, like_count: 0 });
  await store.deleteAccount();
  assert.equal((store.state.post_likes || []).length, 0);
});
