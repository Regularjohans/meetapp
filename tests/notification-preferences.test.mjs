import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { DemoStore } from '../public/js/demo-store.js';
import { LiveStore } from '../public/js/live-store.js';
import { CATEGORIES, localDateISO } from '../public/js/constants.js';

const defaults = { enabled: true, new_activities: true, new_posts: true, activity_categories: [] };
const activityId = 'demo-act-oslo-walk';
const user = (store, id) => { store.state.profile.id = id; store.state.profile.display_name = id; };
const details = categories => ({ title: 'New plan', description: '', city: 'Oslo', meeting_spot: 'Park entrance',
  categories, activity_date: localDateISO(1), start_time: '18:00', end_time: '19:00', max_people: 8, is_phone_call: false });
async function fixture() {
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const store = new DemoStore(); await store.init(); return store;
}
afterEach(() => { delete globalThis.localStorage; });

test('notification preferences default on, stay account scoped, and allow the entire predefined list', async () => {
  const store = await fixture();
  assert.deepEqual(await store.getNotificationPreferences(), defaults);
  await store.setNotificationPreferences({ ...defaults, new_posts: false, activity_categories: [...CATEGORIES].reverse() });
  assert.deepEqual((await store.getNotificationPreferences()).activity_categories, CATEGORIES);
  user(store, 'other'); assert.deepEqual(await store.getNotificationPreferences(), defaults);
  await assert.rejects(store.setNotificationPreferences({ ...defaults, activity_categories: ['#custom'] }), /valid notification/);
  user(store, 'demo-user'); assert.equal((await store.getNotificationPreferences()).new_posts, false);
});

test('new activities use ANY preferred category; empty categories mean all; self is excluded', async () => {
  const store = await fixture();
  await store.setNotificationPreferences({ ...defaults, activity_categories: ['Tennis', 'Music'] });
  user(store, 'demo-host-ingrid');
  const tennis = await store.createActivity(details(['Tennis', 'Free']));
  const music = await store.createActivity(details(['Music']));
  const food = await store.createActivity(details(['Food']));
  user(store, 'demo-user');
  assert.deepEqual(new Set((await store.listNotifications()).map(note => note.activity_id)), new Set([tennis.id, music.id]));
  assert.ok(!(await store.listNotifications()).some(note => note.activity_id === food.id));
  await store.setNotificationPreferences(defaults);
  user(store, 'demo-host-ingrid'); const all = await store.createActivity(details(['Food']));
  assert.ok(!(await store.listNotifications()).some(note => note.activity_id === all.id));
  user(store, 'demo-user'); assert.ok((await store.listNotifications()).some(note => note.activity_id === all.id));
});

test('likes and joins notify only the host once, retire withdrawn notices, and respect master off and mute', async () => {
  const store = await fixture();
  user(store, 'guest'); await store.setActivityLiked(activityId, true); await store.setActivityLiked(activityId, true);
  await store.joinActivity(activityId); await store.joinActivity(activityId);
  user(store, 'demo-host-ingrid');
  assert.deepEqual(new Set((await store.listNotifications()).map(note => note.kind)), new Set(['activity_liked', 'activity_joined']));
  assert.equal((await store.listNotifications()).length, 2);
  user(store, 'guest'); await store.setActivityLiked(activityId, false); await store.leaveActivity(activityId);
  await store.setActivityLiked(activityId, true); await store.joinActivity(activityId);
  user(store, 'demo-host-ingrid'); assert.equal((await store.listNotifications()).length, 0);
  await store.setNotificationPreferences({ ...defaults, enabled: false });
  user(store, 'muted-guest'); await store.setActivityLiked(activityId, true); await store.addActivityComment(activityId, 'Hello');
  user(store, 'demo-host-ingrid'); assert.equal((await store.listNotifications()).length, 0);
  await store.setNotificationPreferences(defaults); await store.setActivityMuted(activityId, true);
  user(store, 'another-guest'); await store.setActivityLiked(activityId, true);
  assert.ok(!store.state.activity_notifications.some(note => note.actor_id === 'another-guest' && note.kind === 'activity_liked'));
});

test('preference changes clear newly disabled alerts without replaying backlog when enabled again', async () => {
  const store = await fixture();
  user(store, 'demo-host-ingrid'); const activity = await store.createActivity(details(['Tennis']));
  user(store, 'demo-user'); assert.ok((await store.listNotifications()).some(note => note.activity_id === activity.id));
  await store.setNotificationPreferences({ ...defaults, enabled: false });
  assert.equal((await store.listNotifications()).length, 0);
  await store.setNotificationPreferences(defaults);
  assert.equal((await store.listNotifications()).length, 0);
});

test('post alerts wait for publication and are sent once; new-post preferences suppress recipients', async () => {
  const store = await fixture();
  const activity = store.state.activities.find(item => item.id === activityId); activity.status = 'completed';
  store.state.participants = ['demo-host-ingrid', 'demo-user'].map(user_id => ({ activity_id: activityId, user_id,
    display_name: user_id, status: 'checked_in', met_confirmed_at: new Date().toISOString() }));
  user(store, 'posts-off'); await store.setNotificationPreferences({ ...defaults, new_posts: false });
  user(store, 'demo-host-ingrid'); const post = await store.createPublicMoment(activityId, { reflection: 'A lovely walk.' });
  assert.equal(store.state.activity_notifications.filter(note => note.kind === 'post_published').length, 0);
  user(store, 'demo-user'); await store.approvePublicMoment(post.id, post.content_revision);
  const notes = store.state.activity_notifications.filter(note => note.kind === 'post_published');
  assert.ok(notes.some(note => note.user_id === 'demo-user' && note.post_id === post.id));
  assert.ok(!notes.some(note => ['demo-host-ingrid', 'posts-off'].includes(note.user_id)));
  await store.approvePublicMoment(post.id, post.content_revision);
  assert.equal(store.state.activity_notifications.filter(note => note.kind === 'post_published').length, notes.length);
});

test('social, discovery and post reads keep their own target, kind, account and fetched cutoff', async () => {
  const store = await fixture(); const uid = store.state.profile.id;
  const old = '2026-12-20T12:00:00Z', newer = '2026-12-20T12:01:00Z';
  store.state.activity_notifications = [
    ['like', 'activity_liked', activityId, null, old, uid], ['join-new', 'activity_joined', activityId, null, newer, uid],
    ['discover', 'activity_created', activityId, null, old, uid], ['post', 'post_published', activityId, 'post-a', old, uid],
    ['post-other', 'post_published', activityId, 'post-b', old, uid], ['comment', 'comment', activityId, null, old, uid],
    ['other-user', 'activity_liked', activityId, null, old, 'other'],
  ].map(([id, kind, activity_id, post_id, created_at, user_id]) => ({ id, kind, activity_id, post_id, created_at, user_id, read_at: null }));
  await store.markActivityEngagementRead(activityId, old);
  assert.deepEqual(store.state.activity_notifications.filter(note => note.read_at).map(note => note.id), ['like']);
  await store.markActivityDiscoveryRead(activityId, old); await store.markPostNotificationsRead('post-a', old);
  assert.deepEqual(store.state.activity_notifications.filter(note => note.read_at).map(note => note.id), ['like', 'discover', 'post']);
});

test('live preference and discovery read RPCs send only current-account options and scoped cutoffs', async () => {
  const store = new LiveStore(); store.user = { id: 'me' }; store.profile = { id: 'me' }; const calls = [];
  store.supabase = { rpc: async (name, args) => { calls.push({ name, args }); return { data: defaults, error: null }; } };
  assert.deepEqual(await store.getNotificationPreferences(), defaults);
  await store.setNotificationPreferences({ ...defaults, activity_categories: ['Tennis', 'Music'] });
  await store.markActivityDiscoveryRead('activity', '2026-12-20T12:00:00.123456+00:00');
  await store.markPostNotificationsRead('post', '2026-12-20T12:00:00.123456+00:00');
  assert.deepEqual(calls, [
    { name: 'get_notification_preferences', args: undefined },
    { name: 'set_notification_preferences', args: { p_enabled: true, p_new_activities: true, p_new_posts: true, p_activity_categories: ['Tennis', 'Music'] } },
    { name: 'mark_activity_discovery_read', args: { p_activity_id: 'activity', p_through_created_at: '2026-12-20T12:00:00.123456+00:00' } },
    { name: 'mark_post_notifications_read', args: { p_post_id: 'post', p_through_created_at: '2026-12-20T12:00:00.123456+00:00' } },
  ]);
});
