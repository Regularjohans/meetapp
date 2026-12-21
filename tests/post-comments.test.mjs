import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { DemoStore } from '../public/js/demo-store.js';
import { LiveStore } from '../public/js/live-store.js';
const activityId = 'demo-act-oslo-walk';
const asUser = (s, id) => { s.state.profile.id = id; s.state.profile.display_name = id; };
afterEach(() => { delete globalThis.localStorage; });
async function fixture() {
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  const s = new DemoStore(); await s.init();
  Object.assign(s.state.activities.find(a => a.id === activityId), { status: 'completed', creator_id: 'author' });
  s.state.participants = ['author', 'partner'].map(user_id => ({ activity_id: activityId, user_id, status: 'checked_in', met_confirmed_at: new Date().toISOString() }));
  asUser(s, 'author'); const post = await s.createPublicMoment(activityId, { reflection: 'Original experience.' });
  asUser(s, 'partner'); await s.approvePublicMoment(post.id, post.content_revision);
  asUser(s, 'visitor'); return { s, post };
}

test('any signed-in user can comment without joining; exact retries are idempotent', async () => {
  const { s, post } = await fixture(); const participants = structuredClone(s.state.participants);
  const comment = await s.addPostComment(post.id, ' Nice walk. ', 'once');
  assert.equal(comment.body, 'Nice walk.'); assert.equal(comment.author_id, 'visitor');
  assert.deepEqual(await s.addPostComment(post.id, 'Nice walk.', 'once'), comment);
  assert.equal(s.state.post_comments.length, 1); assert.deepEqual(s.state.participants, participants);
  await assert.rejects(s.addPostComment(post.id, 'Different body', 'once'), /could not be sent/);
  asUser(s, 'other'); await assert.rejects(s.addPostComment(post.id, 'Nice walk.', 'once'), /could not be sent/);
  await assert.rejects(s.deletePostComment(comment.id), /author/);
  asUser(s, 'visitor'); await s.deletePostComment(comment.id); assert.equal(s.state.post_comments.length, 0);
  for (const text of [' ', 'x'.repeat(2001)]) await assert.rejects(s.addPostComment(post.id, text), /2000/);
  asUser(s, null); await assert.rejects(s.addPostComment(post.id, 'Hello'), /Sign in/);
  await assert.rejects(s.listPostComments(post.id), /Sign in/);
});

test('published edits preserve comments privately and require fresh consent; unchanged saves preserve publication', async () => {
  const { s, post } = await fixture(); await s.addPostComment(post.id, 'Before the edit', 'retained');
  asUser(s, 'author');
  const unchanged = await s.updatePublicMoment(post.id, { reflection: ' Original experience. ' }, post.content_revision);
  assert.equal(unchanged.is_published, true); assert.equal(unchanged.content_revision, post.content_revision);
  const edited = await s.updatePublicMoment(post.id, { reflection: 'A revised experience.' }, post.content_revision);
  assert.equal(edited.is_published, false); assert.equal(edited.published_at, null);
  assert.deepEqual(edited.approved_by, ['author']); assert.notEqual(edited.content_revision, post.content_revision);
  assert.ok(s.state.activity_notifications.some(n => n.user_id === 'partner' && n.kind === 'post_approval_requested' && n.event_id === edited.content_revision));
  asUser(s, 'visitor'); assert.deepEqual(await s.listPostComments(post.id), []);
  await assert.rejects(s.addPostComment(post.id, 'During review'), /unavailable/);
  asUser(s, 'partner'); await assert.rejects(s.approvePublicMoment(post.id, post.content_revision), { code: '40001' });
  await assert.rejects(s.updatePublicMoment(post.id, { reflection: 'Not mine' }, edited.content_revision), /author/);
  await s.approvePublicMoment(post.id, edited.content_revision);
  asUser(s, 'visitor'); assert.equal((await s.listPostComments(post.id))[0].id, 'retained');
  asUser(s, 'author'); await s.deletePublicMoment(post.id); assert.equal(s.state.post_comments.length, 0);
});

test('post comments respect blocks in both directions and stable pagination', async () => {
  const { s, post } = await fixture();
  s.state.post_comments = ['a', 'b', 'c'].map(id => ({ id, post_id: post.id, author_id: 'visitor', created_at: '2026-12-21T12:00:00Z' }));
  assert.deepEqual((await s.listPostComments(post.id, { limit: 2 })).map(c => c.id), ['b', 'c']);
  assert.deepEqual((await s.listPostComments(post.id, { before: s.state.post_comments[1] })).map(c => c.id), ['a']);
  asUser(s, 'other'); s.state.blocked_users = [{ blocker_id: 'visitor', blocked_id: 'other' }];
  assert.deepEqual(await s.listPostComments(post.id), []);
  s.state.blocked_users = [{ blocker_id: 'author', blocked_id: 'other' }];
  await assert.rejects(s.addPostComment(post.id, 'Blocked'), /unavailable/);
  s.state.blocked_users = [{ blocker_id: 'other', blocked_id: 'author' }];
  await assert.rejects(s.addPostComment(post.id, 'Blocked'), /unavailable/);
});

test('live retries only recover the same author/post/body and signed-out calls never write', async () => {
  const s = new LiveStore(); s.user = { id: 'me' }; s.profile = { id: 'me' };
  const calls = []; let storedBody = 'Hello';
  s.supabase = { from(table) {
    assert.equal(table, 'post_comments'); let insert = false;
    return {
      insert(payload) { insert = true; calls.push(payload); return this; },
      select() { return this; }, eq(key, value) { calls.push([key, value]); return this; },
      async single() { return insert ? { error: { code: '23505' } } : { data: { id: 'retry', body: storedBody } }; },
    };
  } };
  assert.equal((await s.addPostComment('post', ' Hello ', 'retry')).id, 'retry');
  assert.deepEqual(calls.slice(1), [['id', 'retry'], ['author_id', 'me'], ['post_id', 'post']]);
  storedBody = 'Another body'; await assert.rejects(s.addPostComment('post', 'Hello', 'retry'), { code: '23505' });
  s.user = null; const count = calls.length;
  await assert.rejects(s.addPostComment('post', 'Hello'), /Sign in/);
  await assert.rejects(s.deletePostComment('retry'), /Sign in/); assert.equal(calls.length, count);
});
