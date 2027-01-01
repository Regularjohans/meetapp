import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { DemoStore } from '../public/js/demo-store.js';
import { isPublicListing, partitionMeetups } from '../public/js/activity-order.js';
import { cancellationCommentBody, isCancelledActivity, normalizeCancellationMessage } from '../public/js/activity-cancellation.js';

const activityId = 'cancellation-plan';
const user = (store, id) => { store.state.profile = id ? { id, display_name: id } : null; };

async function fixture() {
  const saved = new Map();
  let writes = 0;
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { writes++; saved.set(key, value); },
    removeItem: key => saved.delete(key),
  };
  const store = new DemoStore();
  await store.init();
  user(store, 'host');
  store.state.activities = [{
    id: activityId, creator_id: 'host', host_name: 'host', title: 'Run in the park',
    description: 'Meet at the main entrance.', city: 'Oslo', meeting_spot: 'Main entrance',
    category: 'Running', categories: ['Running'], activity_date: '2099-06-01',
    start_time: '18:00', end_time: '19:00', max_people: 12, status: 'open',
    created_at: '2027-01-01T12:00:00.000Z', updated_at: '2027-01-01T12:00:00.000Z',
    started_at: null, completed_at: null,
  }];
  store.state.participants = [['host', 'joined'], ['guest', 'joined'], ['checked-in', 'checked_in'], ['left', 'left']]
    .map(([user_id, status]) => ({ id: `part-${user_id}`, activity_id: activityId, user_id,
      display_name: user_id, role: user_id === 'host' ? 'host' : 'guest', status, checked_in_at: null }));
  store.state.activity_comments = [{ id: 'old-comment', activity_id: activityId, author_id: 'guest',
    display_name: 'guest', body: 'See you there!', created_at: '2027-01-01T12:01:00.000Z', updated_at: '2027-01-01T12:01:00.000Z' }];
  store.state.activity_likes = [{ activity_id: activityId, user_id: 'guest' }];
  store.state.activity_notifications = [];
  store.state.activity_comment_preferences = [];
  store.state.notification_preferences = [];
  store.state.blocked_users = [];
  store.state.public_moments = [];
  store.save();
  return { store, saved, writes: () => writes };
}

afterEach(() => { delete globalThis.localStorage; });

test('host cancellation preserves the plan and participants, with one optional explanation in comments', async () => {
  const { store, writes } = await fixture();
  const original = structuredClone(store.state);
  const beforeWrites = writes();
  const cancelled = await store.cancelActivity(activityId, { message: '  Sorry, something came up. I will host again tomorrow.  ' });
  assert.equal(writes() - beforeWrites, 1);
  assert.equal(cancelled.status, 'ended_early');
  assert.equal(isCancelledActivity(cancelled), true);
  assert.equal(cancelled.cancelled_at, cancelled.completed_at);
  assert.equal(cancelled.updated_at, cancelled.cancelled_at);
  assert.equal(cancelled.cancellation_message, 'Sorry, something came up. I will host again tomorrow.');
  assert.match(cancelled.cancellation_comment_id, /^[\da-f-]{36}$/i);
  assert.deepEqual(store.state.participants, original.participants);
  assert.deepEqual(store.state.activity_likes, original.activity_likes);
  assert.deepEqual(store.state.activity_comments[0], original.activity_comments[0]);
  assert.equal(store.state.activities.length, 1);
  const comment = store.state.activity_comments[1];
  assert.equal(comment.id, cancelled.cancellation_comment_id);
  assert.equal(comment.author_id, 'host');
  assert.equal(comment.body, `Activity cancelled by the host.\n\n${cancelled.cancellation_message}`);
  assert.deepEqual(new Set(store.state.activity_notifications.map(note => note.user_id)), new Set(['guest', 'checked-in']));
  assert.ok(store.state.activity_notifications.every(note => note.kind === 'comment' && note.comment_id === comment.id));
});

test('cancellation needs no attendance confirmation or explanation and retries are idempotent', async () => {
  const { store, writes } = await fixture();
  const cancelled = await store.cancelActivity(activityId);
  assert.equal(cancelled.cancellation_message, '');
  assert.equal(store.state.activity_comments.at(-1).body, 'Activity cancelled by the host.');
  const beforeRetry = structuredClone(store.state), beforeWrites = writes();
  assert.deepEqual(await store.cancelActivity(activityId, { message: 'A duplicate retry' }), cancelled);
  assert.deepEqual(store.state, beforeRetry);
  assert.equal(writes(), beforeWrites);
});

test('only the signed-in host can cancel, including an already cancelled plan', async () => {
  const { store, writes } = await fixture();
  for (const id of [null, 'guest']) {
    user(store, id);
    const before = structuredClone(store.state), beforeWrites = writes();
    await assert.rejects(store.cancelActivity(activityId), /Sign in|Only the host/);
    assert.deepEqual(store.state, before);
    assert.equal(writes(), beforeWrites);
  }
  user(store, 'host');
  await assert.rejects(store.cancelActivity('missing'), /Only the host/);
  await store.cancelActivity(activityId);
  user(store, 'guest');
  await assert.rejects(store.cancelActivity(activityId), /Only the host/);
});

test('active, completed and safety-ended plans cannot be turned into host cancellations', async () => {
  const { store, writes } = await fixture();
  for (const status of ['active', 'completed', 'ended_early', 'cancelled']) {
    store.state.activities[0].status = status;
    const before = structuredClone(store.state), beforeWrites = writes();
    await assert.rejects(store.cancelActivity(activityId), /Only an upcoming activity/);
    assert.deepEqual(store.state, before);
    assert.equal(writes(), beforeWrites);
    assert.equal(isCancelledActivity(store.state.activities[0]), false);
  }
});

test('cancellation trims the explanation and rejects more than 1000 characters before saving', async () => {
  const { store, writes } = await fixture();
  const before = structuredClone(store.state), beforeWrites = writes();
  await assert.rejects(store.cancelActivity(activityId, { message: 'a'.repeat(1001) }), /1,000/);
  assert.deepEqual(store.state, before);
  assert.equal(writes(), beforeWrites);
  const cancelled = await store.cancelActivity(activityId, { message: `  ${'a'.repeat(1000)}  ` });
  assert.equal(cancelled.cancellation_message.length, 1000);
  assert.equal(normalizeCancellationMessage(null), '');
  assert.equal(cancellationCommentBody('  Hello  '), 'Activity cancelled by the host.\n\nHello');
});

test('cancellation notices respect master preferences, activity mute, both block directions and recipient status', async () => {
  const { store } = await fixture();
  const states = [['enabled', 'joined'], ['muted', 'joined'], ['disabled', 'joined'],
    ['blocks-host', 'joined'], ['host-blocks', 'joined'], ['walked-away', 'walked_away']];
  store.state.participants.push(...states.map(([user_id, status]) => ({ id: `part-${user_id}`, activity_id: activityId, user_id, status })));
  store.state.activity_comment_preferences.push({ activity_id: activityId, user_id: 'muted', muted: true });
  store.state.notification_preferences.push({ user_id: 'disabled', enabled: false },
    { user_id: 'enabled', enabled: true, new_activities: false, new_posts: false });
  store.state.blocked_users.push({ blocker_id: 'blocks-host', blocked_id: 'host' }, { blocker_id: 'host', blocked_id: 'host-blocks' });
  await store.cancelActivity(activityId);
  assert.deepEqual(new Set(store.state.activity_notifications.map(note => note.user_id)), new Set(['guest', 'checked-in', 'enabled']));
  user(store, 'guest');
  const notices = await store.listNotifications();
  assert.equal(notices.length, 1);
  assert.equal(notices[0].body, 'Activity cancelled by the host.');
});

test('cancelled plans stay in participant history and comments, but cannot be discovered, joined or posted', async () => {
  const { store } = await fixture();
  await store.cancelActivity(activityId, { message: 'We will try again tomorrow.' });
  user(store, 'guest');
  const activities = await store.listActivities();
  assert.equal(activities.length, 1);
  assert.equal(isPublicListing(activities[0]), false);
  const { upcoming, history } = partitionMeetups(activities);
  assert.equal(upcoming.length, 0);
  assert.equal(history[0].cancellation_message, 'We will try again tomorrow.');
  assert.equal((await store.listActivityComments(activityId)).length, 2);
  await assert.rejects(store.createPublicMoment(activityId, { reflection: 'This did not happen.' }), /not available for posts/);
  user(store, 'new-guest');
  await assert.rejects(store.joinActivity(activityId), /cancelled/);
  assert.ok(!store.state.participants.some(participant => participant.user_id === 'new-guest'));
});

test('failed persistence rolls back cancellation, comment and notices together, allowing one clean retry', async () => {
  const { store, saved } = await fixture();
  const before = structuredClone(store.state), beforeSaved = new Map(saved);
  const setItem = localStorage.setItem;
  localStorage.setItem = () => { throw new Error('Storage full'); };
  await assert.rejects(store.cancelActivity(activityId, { message: 'Sorry!' }), /Storage full/);
  assert.deepEqual(store.state, before);
  assert.deepEqual(saved, beforeSaved);
  localStorage.setItem = setItem;
  await store.cancelActivity(activityId, { message: 'Sorry!' });
  assert.equal(store.state.activity_comments.length, 2);
  assert.equal(store.state.activity_notifications.length, 2);
});

test('a failing view subscriber cannot turn a saved cancellation into a failed request', async () => {
  const { store } = await fixture();
  store.commentListeners = new Set([{ activityId, callback: () => { throw new Error('View closed'); } }]);
  const cancelled = await store.cancelActivity(activityId);
  assert.equal(isCancelledActivity(cancelled), true);
  assert.equal(store.state.activity_comments.length, 2);
});

test('stale host edit and delete calls cannot alter the retained cancellation record', async () => {
  const { store, writes } = await fixture();
  await store.cancelActivity(activityId, { message: 'Sorry, we need to postpone.' });
  const before = structuredClone(store.state), beforeWrites = writes();
  await assert.rejects(store.updateActivity(activityId, { title: 'A different plan' }), /Cancelled activities.*cannot be edited/);
  await assert.rejects(store.deleteActivity(activityId), /Cancelled activities.*cannot be deleted/);
  assert.deepEqual(store.state, before);
  assert.equal(writes(), beforeWrites);
});

test('cancellation comment and its notifications cannot be edited or deleted through a stale comment action', async () => {
  const { store, writes } = await fixture();
  const cancelled = await store.cancelActivity(activityId, { message: 'Sorry, we need to postpone.' });
  const before = structuredClone(store.state), beforeWrites = writes();
  await assert.rejects(store.updateActivityComment(cancelled.cancellation_comment_id, 'We are on after all'), /Cancellation messages.*cannot be edited/);
  await assert.rejects(store.deleteActivityComment(cancelled.cancellation_comment_id), /Cancellation messages.*cannot be deleted/);
  assert.deepEqual(store.state, before);
  assert.equal(writes(), beforeWrites);
  const followup = await store.addActivityComment(activityId, 'I will post a new activity tomorrow.');
  await store.updateActivityComment(followup.id, 'I will post a new activity on Friday.');
  await store.deleteActivityComment(followup.id);
  assert.ok(store.state.activity_comments.some(comment => comment.id === cancelled.cancellation_comment_id));
  assert.ok(!store.state.activity_comments.some(comment => comment.id === followup.id));
});

test('ordinary activity deletion remains available and account deletion still removes cancelled records', async () => {
  const { store } = await fixture();
  await store.deleteActivity(activityId);
  assert.ok(!store.state.activities.some(activity => activity.id === activityId));
  assert.ok(!store.state.participants.some(participant => participant.activity_id === activityId));
  const cancelledStore = (await fixture()).store;
  const cancelled = await cancelledStore.cancelActivity(activityId);
  await cancelledStore.deleteAccount();
  assert.ok(!cancelledStore.state.activities.some(activity => activity.id === activityId));
  assert.ok(!cancelledStore.state.activity_comments?.some(comment => comment.id === cancelled.cancellation_comment_id));
  assert.ok(!cancelledStore.state.activity_notifications?.some(note => note.comment_id === cancelled.cancellation_comment_id));
});
