import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { groupCommentThreads } from '../public/js/activity-order.js';
import { DemoStore } from '../public/js/demo-store.js';

test('groupCommentThreads groups replies under root comment in chronological order and handles reply-to-reply + orphans', () => {
  const rows = [
    { id: 'c1', display_name: 'Ana', parent_comment_id: null },
    { id: 'c2', display_name: 'Bo', parent_comment_id: null },
    { id: 'r1', display_name: 'Cy', parent_comment_id: 'c1' },
    { id: 'r2', display_name: 'Di', parent_comment_id: 'r1' },
    { id: 'orphan', display_name: 'Ev', parent_comment_id: 'deleted-id' },
  ];
  const threaded = groupCommentThreads(rows);
  assert.deepEqual(threaded.map(x => [x.comment.id, x.isReply, x.replyToName]), [
    ['c1', false, ''],
    ['r1', true, 'Ana'],
    ['r2', true, 'Cy'],
    ['c2', false, ''],
    ['orphan', false, ''],
  ]);
});

test('DemoStore supports activity & post comment replies and idempotent likes', async () => {
  const prevStorage = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = {
    getItem: k => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k),
  };
  try {
    const demo = new DemoStore();
    await demo.init();
    const activities = await demo.listActivities();
    const act = activities[0];
    const root = await demo.addActivityComment(act.id, 'See you there!', '11111111-1111-4111-8111-111111111111');
    const reply = await demo.addActivityComment(act.id, 'Sounds great!', '22222222-2222-4222-8222-222222222222', root.id);
    assert.equal(reply.parent_comment_id, root.id);
    assert.equal(reply.like_count, 0);

    assert.deepEqual(await demo.setActivityCommentLike(root.id, true), { like_count: 1, liked_by_me: true });
    assert.deepEqual(await demo.setActivityCommentLike(root.id, true), { like_count: 1, liked_by_me: true });
    const list = await demo.listActivityComments(act.id);
    assert.equal(list.find(c => c.id === root.id).like_count, 1);
    assert.equal(list.find(c => c.id === root.id).liked_by_me, true);
    assert.equal(list.find(c => c.id === reply.id).parent_comment_id, root.id);

    assert.deepEqual(await demo.setActivityCommentLike(root.id, false), { like_count: 0, liked_by_me: false });

    const moments = await demo.listPublicMoments();
    const post = moments.find(m => m.is_published);
    if (post) {
      const pRoot = await demo.addPostComment(post.id, 'Fun meetup!', '33333333-3333-4333-8333-333333333333');
      const pReply = await demo.addPostComment(post.id, 'Agreed!', '44444444-4444-4444-8444-444444444444', pRoot.id);
      assert.equal(pReply.parent_comment_id, pRoot.id);
      assert.deepEqual(await demo.setPostCommentLike(pRoot.id, true), { like_count: 1, liked_by_me: true });
      assert.deepEqual(await demo.setPostCommentLike(pRoot.id, false), { like_count: 0, liked_by_me: false });
    }
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('explore quick-day strip includes This week alongside Tomorrow and This weekend', async () => {
  const src = await readFile(new URL('../public/js/ui/explore.js', import.meta.url), 'utf8');
  assert.match(src, /data-quick-day="TOMORROW"/);
  assert.match(src, /data-quick-day="WEEKEND"/);
  assert.match(src, /data-quick-day="WEEK"[^>]*>This week</);
});
