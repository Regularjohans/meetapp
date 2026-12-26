import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { DemoStore } from '../public/js/demo-store.js';
import { LiveStore } from '../public/js/live-store.js';

const activityId = 'demo-act-oslo-walk';
const asUser = (store, id) => { store.state.profile.id = id; store.state.profile.display_name = id; };
const preferences = { enabled: true, new_activities: true, new_posts: true, activity_categories: [] };
async function fixture() {
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  const store = new DemoStore(); await store.init();
  Object.assign(store.state.activities.find(a => a.id === activityId), { status: 'open', creator_id: 'author' });
  store.state.participants = ['author', 'first', 'second'].map(user_id => ({
    activity_id: activityId, user_id, display_name: user_id, status: 'joined', met_confirmed_at: null,
  }));
  asUser(store, 'author'); return store;
}
afterEach(() => { delete globalThis.localStorage; });

test('participants can each publish one individual instant post without approval or participant names', async () => {
  const s = await fixture();
  const postA = await s.createPublicMoment(activityId, { reflection: 'Great walk by the river.' });
  assert.equal(postA.is_published, true);
  assert.ok(postA.published_at);
  assert.deepEqual(postA.participant_ids, ['author']);
  assert.deepEqual(postA.participant_names, []);
  assert.equal(s.state.activity_notifications.filter(n => n.kind === 'post_approval_requested').length, 0);
  assert.ok(s.state.activity_notifications.some(n => n.kind === 'post_published' && n.post_id === postA.id && n.user_id === 'first'));

  await assert.rejects(s.createPublicMoment(activityId, { reflection: 'Duplicate from me.' }), /already shared/);

  asUser(s, 'first');
  const postB = await s.createPublicMoment(activityId, { reflection: 'Loved the coffee stop!' });
  assert.equal(postB.is_published, true);
  assert.notEqual(postB.id, postA.id);
  assert.deepEqual(postB.participant_ids, ['first']);
  assert.deepEqual(postB.participant_names, []);

  asUser(s, 'outsider');
  const visible = await s.listPublicMoments();
  assert.ok(visible.some(m => m.id === postA.id && m.participant_names.length === 0));
  assert.ok(visible.some(m => m.id === postB.id && m.participant_names.length === 0));
  await assert.rejects(s.createPublicMoment(activityId, { reflection: 'I did not join.' }), /Join or host/);
});

test('left participants and ended_early activities cannot create new posts', async () => {
  const s = await fixture();
  s.state.participants.push({ activity_id: activityId, user_id: 'leaver', display_name: 'leaver', status: 'left' });
  asUser(s, 'leaver');
  await assert.rejects(s.createPublicMoment(activityId, { reflection: 'I left.' }), /Join or host/);

  s.state.activities.find(a => a.id === activityId).status = 'ended_early';
  asUser(s, 'author');
  await assert.rejects(s.createPublicMoment(activityId, { reflection: 'Ended early.' }), /not available/);
});

test('edits stay published, bump revision, reject stale revisions and non-authors', async () => {
  const s = await fixture();
  const post = await s.createPublicMoment(activityId, { reflection: 'Original text.' });
  const beforeNotes = s.state.activity_notifications.length;

  const unchanged = await s.updatePublicMoment(post.id, { reflection: ' Original text. ' }, post.content_revision);
  assert.equal(unchanged.content_revision, post.content_revision);
  assert.equal(unchanged.is_published, true);

  const edited = await s.updatePublicMoment(post.id, { reflection: 'Revised text.' }, post.content_revision);
  assert.notEqual(edited.content_revision, post.content_revision);
  assert.equal(edited.is_published, true);
  assert.equal(edited.reflection, 'Revised text.');
  assert.equal(s.state.activity_notifications.length, beforeNotes);
  assert.equal(s.state.activity_notifications.filter(n => n.kind === 'post_approval_requested').length, 0);

  await assert.rejects(s.updatePublicMoment(post.id, { reflection: 'Stale edit.' }, post.content_revision), { code: '40001' });
  asUser(s, 'first');
  await assert.rejects(s.updatePublicMoment(post.id, { reflection: 'Not mine.' }, edited.content_revision), /author/);
});

test('post notifications respect master/new_posts/mute/blocks on instant publish', async () => {
  const s = await fixture();
  asUser(s, 'first'); await s.setNotificationPreferences({ ...preferences, new_posts: false });
  asUser(s, 'second'); await s.setActivityMuted(activityId, true);
  asUser(s, 'author');
  const post = await s.createPublicMoment(activityId, { reflection: 'Hello Oslo!' });
  const publishedNotes = s.state.activity_notifications.filter(n => n.kind === 'post_published' && n.post_id === post.id);
  assert.ok(!publishedNotes.some(n => ['author', 'first', 'second'].includes(n.user_id)));
});

test('live adapters require the preview revision and use scoped approval/read/edit RPCs', async () => {
  const s = new LiveStore(); s.user = { id: 'me' }; const calls = [];
  s.supabase = { rpc: async (name, args) => { calls.push({ name, args }); return { data: { id: 'post' }, error: null }; } };
  await assert.rejects(s.approvePublicMoment('post'), /Open the post/); assert.equal(calls.length, 0);
  await s.approvePublicMoment('post', 'revision'); await s.declinePublicMoment('post', 'revision');
  await s.updatePublicMoment('post', { reflection: ' Edited text ' }, 'revision');
  await s.markPostApprovalRequestsRead('post', '2026-12-20T21:00:00.123456+00:00');
  assert.deepEqual(calls, [
    { name: 'approve_public_moment', args: { p_moment_id: 'post', p_expected_revision: 'revision' } },
    { name: 'decline_public_moment', args: { p_moment_id: 'post', p_expected_revision: 'revision' } },
    { name: 'update_public_moment', args: { p_moment_id: 'post', p_reflection: 'Edited text', p_expected_revision: 'revision' } },
    { name: 'mark_post_approval_requests_read', args: { p_post_id: 'post', p_through_created_at: '2026-12-20T21:00:00.123456+00:00' } },
  ]);
  const conflict = Object.assign(new Error('Post changed'), { code: '40001' });
  s.supabase.rpc = async () => ({ error: conflict });
  await assert.rejects(s.approvePublicMoment('post', 'revision'), conflict);
});
