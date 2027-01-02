import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getPostDateTile } from '../public/js/ui/feed.js';
import { HEART_STYLE_KINDS, getLikeHeartColor, getLikeHeartStyle, renderHeartSvg, renderPostLike } from '../public/js/ui/activity-likes.js';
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

test('flat Post cards keep Share visible, remove Plan one like this, and use patterned random hearts', async () => {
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
  assert.match(feedSrc, /post-author-avatar avatar-tooltip-host/);
  assert.match(feedSrc, /data-tooltip="\$\{escapeHtml\(authorName\)\}"/);
  assert.match(feedSrc, /\$\{isOwner \? `<details class="post-options-menu">/);
  const postFooter = feedSrc.slice(feedSrc.indexOf('class="post-card-footer"'));
  assert.match(postFooter, /data-mod-moment="\$\{id\}"/);
  assert.match(feedSrc, /<span>Comments<\/span>/);
  assert.match(feedSrc, /post-share-btn/);
  assert.match(feedSrc, /renderPostLike\(m\)/);
  assert.match(feedSrc, /data-post-comment/);
  assert.match(feedSrc, /data-stripe-count=/);
  assert.doesNotMatch(feedSrc, /Plan one like this|data-plan-like-this|buildPlanLikeThisParams/);
  assert.doesNotMatch(feedSrc, /<details class="card compact-card post-story-card/);
  assert.doesNotMatch(feedSrc, /post-date-sep/);
  assert.match(exploreSrc, /renderActivityConversationLink\(a, \{ compact: true \}\)/);
  assert.match(exploreSrc, /discovery-card-footer/);
  assert.match(exploreSrc, /discovery-host-avatar avatar-tooltip-host/);
  assert.match(exploreSrc, /data-tooltip="\$\{escapeHtml\(hostTooltip\)\}"/);
  assert.doesNotMatch(exploreSrc, /<strong>\$\{escapeHtml\(a\.host_name/);
  const tagsBlock = exploreSrc.slice(exploreSrc.indexOf('class="discovery-card-tags"'), exploreSrc.indexOf('class="discovery-card-footer"'));
  assert.match(tagsBlock, /discovery-capacity/);
  assert.match(tagsBlock, /discovery-membership/);
  const summaryBlock = exploreSrc.slice(exploreSrc.indexOf('class="booking-card discovery-card-summary'), exploreSrc.indexOf('class="compact-card-body'));
  assert.match(summaryBlock, /data-share-activity="/);
  assert.match(summaryBlock, /data-report-activity="/);
  const bodyBlock = exploreSrc.slice(exploreSrc.indexOf('class="compact-card-body'), exploreSrc.indexOf('function findSimilarActivities'));
  assert.doesNotMatch(bodyBlock, /data-share-activity="|data-report-activity="/);
  assert.match(exploreSrc, /\[data-share-activity\][\s\S]{0,160}preventDefault\(\);[\s\S]{0,40}stopPropagation\(\);/);
  assert.match(exploreSrc, /\[data-report-activity\][\s\S]{0,160}preventDefault\(\);[\s\S]{0,40}stopPropagation\(\);/);
  assert.match(commentsSrc, /renderHeartSvg\(`acomment:/);
  assert.match(postCommentsSrc, /renderHeartSvg\(`pcomment:/);
  assert.doesNotMatch(discoveryCss, /\.discovery-host-row\s*\{[^}]*border-top:\s*1px/);
  assert.match(discoveryCss, /\.discovery-card-footer\s*\{[^}]*border-top:\s*0/);
  assert.match(stylesCss, /\.avatar-tooltip-host::after\s*\{[^}]*attr\(data-tooltip\)/);
  assert.match(stylesCss, /\.activity-like\[aria-pressed="true"\] svg\s*\{[^}]*--like-heart-fill/);
  assert.match(stylesCss, /\.comment-like-btn\.is-liked \.comment-heart\s*\{\s*fill:\s*var\(--like-heart-fill,/);
  assert.match(stylesCss, /\.post-story-card\[class\*="card-tone-"\]::before/);
});

test('100 consecutive heart likes span rainbow, chessboard, tiger, zebra, dots and vast non-repeating variety', () => {
  for (const required of ['rainbow', 'chessboard', 'tiger', 'zebra', 'dots', 'plaid', 'diamonds', 'aurora', 'radial']) {
    assert.ok(HEART_STYLE_KINDS.includes(required), `Missing kind: ${required}`);
  }

  const seenKinds = new Set();
  const seenSignatures = new Set();
  for (let i = 0; i < 100; i += 1) {
    const key = `variety-test:${i}`;
    const style = getLikeHeartStyle(key, true);
    seenKinds.add(style.kind);
    seenSignatures.add(`${style.kind}:${Math.floor(style.hue / 18)}:${style.variant % 4}`);
    const svg = renderHeartSvg(key, true, { className: 'comment-heart' });
    if (style.kind === 'solid') {
      assert.match(svg, /--like-heart-fill:hsl\(/);
    } else {
      assert.match(svg, /<defs>.*<\/defs>/);
      assert.match(svg, /--like-heart-fill:url\(#hf-\d+\)/);
    }
  }
  assert.ok(seenKinds.size >= 10, `Expected >= 10 distinct kinds, got ${seenKinds.size}`);
  assert.ok(seenSignatures.size >= 85, `Expected >= 85 unique signatures out of 100, got ${seenSignatures.size}`);

  const first = getLikeHeartColor('pcomment:test-1', true);
  assert.match(first, /^hsl\(\d+ 72% 32%\)$/);
  assert.equal(getLikeHeartColor('pcomment:test-1'), first);
  assert.notEqual(getLikeHeartColor('pcomment:test-1', true), first);

  const html = renderPostLike({ id: 'p-1', author_name: 'Nikita', liked_by_me: true, like_count: 3 });
  assert.match(html, /data-like-post="p-1"/);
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
