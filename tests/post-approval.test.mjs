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
  Object.assign(store.state.activities.find(a => a.id === activityId), { status: 'completed', creator_id: 'author' });
  store.state.participants = ['author', 'first', 'second'].map(user_id => ({ activity_id: activityId, user_id, display_name: user_id, status: 'checked_in', met_confirmed_at: new Date().toISOString() }));
  asUser(store, 'author'); return store;
}
afterEach(() => { delete globalThis.localStorage; });

test('a new private experience requests only snapshot participants and never includes its text in alerts', async () => {
  const s = await fixture();
  s.state.participants.push({ activity_id: activityId, user_id: 'unconfirmed', status: 'joined' });
  const post = await s.createPublicMoment(activityId, { reflection: 'Private full experience.' });
  await assert.rejects(s.createPublicMoment(activityId, { reflection: 'Duplicate story.' }), /post already exists/);
  const notes = s.state.activity_notifications.filter(n => n.kind === 'post_approval_requested');
  assert.deepEqual(notes.map(n => n.user_id).sort(), ['first', 'second']);
  assert.ok(notes.every(n => n.post_id === post.id && n.event_id === post.content_revision && !n.body.includes(post.reflection)));
  asUser(s, 'unconfirmed'); assert.ok(!(await s.listPublicMoments()).some(m => m.id === post.id));
  await assert.rejects(s.approvePublicMoment(post.id, post.content_revision), /participants/);
  await assert.rejects(s.createPublicMoment(activityId, { reflection: 'Not confirmed.' }), /confirmed meetup participants/);
  asUser(s, 'first'); assert.equal((await s.listPublicMoments()).find(m => m.id === post.id).reflection, post.reflection);
});

test('approval binds the preview revision; text edits reset consent and only actual edits request review again', async () => {
  const s = await fixture(); const post = await s.createPublicMoment(activityId, { reflection: 'Original text.' });
  asUser(s, 'first'); await s.approvePublicMoment(post.id, post.content_revision);
  asUser(s, 'author');
  const edited = await s.updatePublicMoment(post.id, { reflection: 'Revised text.' }, post.content_revision);
  assert.notEqual(edited.content_revision, post.content_revision);
  assert.deepEqual(edited.approved_by, ['author']); assert.deepEqual(edited.declined_by, []);
  assert.ok(s.state.activity_notifications.filter(n => n.event_id === post.content_revision).every(n => n.read_at));
  const before = s.state.activity_notifications.length;
  const unchanged = await s.updatePublicMoment(post.id, { reflection: ' Revised text. ' }, edited.content_revision);
  assert.equal(unchanged.content_revision, edited.content_revision); assert.equal(s.state.activity_notifications.length, before);
  await assert.rejects(s.updatePublicMoment(post.id, { reflection: 'Stale edit.' }, post.content_revision), { code: '40001' });
  asUser(s, 'first');
  await assert.rejects(s.approvePublicMoment(post.id, post.content_revision), { code: '40001' });
  await assert.rejects(s.declinePublicMoment(post.id, post.content_revision), { code: '40001' });
  await assert.rejects(s.updatePublicMoment(post.id, { reflection: 'Not mine.' }, edited.content_revision), /author/);
  await s.approvePublicMoment(post.id, edited.content_revision);
  assert.equal((await s.approvePublicMoment(post.id, edited.content_revision)).is_published, false);
  asUser(s, 'second'); const published = await s.approvePublicMoment(post.id, edited.content_revision);
  assert.equal(published.is_published, true);
  const publishedCount = s.state.activity_notifications.filter(n => n.kind === 'post_published').length;
  await s.approvePublicMoment(post.id, edited.content_revision);
  assert.equal(s.state.activity_notifications.filter(n => n.kind === 'post_published').length, publishedCount);
  await assert.rejects(s.declinePublicMoment(post.id, edited.content_revision), /already been published/);
});

test('decline keeps the post private, retires pending requests and requires an author edit for a new review', async () => {
  const s = await fixture(); const post = await s.createPublicMoment(activityId, { reflection: 'An experience.' });
  asUser(s, 'first'); const declined = await s.declinePublicMoment(post.id, post.content_revision);
  assert.deepEqual(declined.declined_by, ['first']); assert.equal(declined.is_published, false);
  await s.declinePublicMoment(post.id, post.content_revision);
  assert.ok(s.state.activity_notifications.filter(n => n.post_id === post.id).every(n => n.read_at));
  asUser(s, 'second'); await assert.rejects(s.approvePublicMoment(post.id, post.content_revision), /declined/);
  asUser(s, 'outsider'); assert.ok(!(await s.listPublicMoments()).some(m => m.id === post.id));
  asUser(s, 'author'); assert.deepEqual((await s.listPublicMoments()).find(m => m.id === post.id).declined_by, ['first']);
  const revised = await s.updatePublicMoment(post.id, { reflection: 'A revised experience.' }, post.content_revision);
  assert.deepEqual(revised.declined_by, []);
  assert.equal(s.state.activity_notifications.filter(n => n.event_id === revised.content_revision && !n.read_at).length, 2);
});

test('approval requests respect master/mute/blocks, ignore public-post preferences, and read only their target/cutoff', async () => {
  const s = await fixture();
  asUser(s, 'first'); await s.setNotificationPreferences({ ...preferences, new_posts: false });
  asUser(s, 'second'); await s.setActivityMuted(activityId, true);
  asUser(s, 'author'); const post = await s.createPublicMoment(activityId, { reflection: 'Review me.' });
  assert.deepEqual(s.state.activity_notifications.filter(n => n.kind === 'post_approval_requested').map(n => n.user_id), ['first']);
  const note = s.state.activity_notifications.find(n => n.post_id === post.id);
  asUser(s, 'first'); await s.markPostNotificationsRead(post.id, '9999'); assert.equal(note.read_at, null);
  await s.markPostApprovalRequestsRead(post.id, '0000'); assert.equal(note.read_at, null);
  await s.markPostApprovalRequestsRead('other-post', '9999'); assert.equal(note.read_at, null);
  await s.markPostApprovalRequestsRead(post.id, note.created_at); assert.ok(note.read_at);
  await s.setNotificationPreferences({ ...preferences, enabled: false });
  asUser(s, 'author'); const edited = await s.updatePublicMoment(post.id, { reflection: 'Review me again.' }, post.content_revision);
  assert.ok(!s.state.activity_notifications.some(n => n.event_id === edited.content_revision));
  asUser(s, 'first'); await s.setNotificationPreferences(preferences); await s.blockUser('author');
  asUser(s, 'author'); const blocked = await s.updatePublicMoment(post.id, { reflection: 'A third version.' }, edited.content_revision);
  assert.ok(!s.state.activity_notifications.some(n => n.event_id === blocked.content_revision));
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
