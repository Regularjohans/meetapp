import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { DemoStore } from '../public/js/demo-store.js';
import { LiveStore } from '../public/js/live-store.js';
import { activityChangeSummary } from '../public/js/activity-data.js';

const activityId = 'demo-act-oslo-walk';
afterEach(() => { delete globalThis.localStorage; });
async function fixture() {
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const store = new DemoStore(); await store.init();
  return store;
}
function asUser(store, id) { store.state.profile.id = id; store.state.profile.display_name = id; }
function asHost(store) { asUser(store, 'demo-host-ingrid'); }
async function activity(store) { return (await store.listActivities()).find(row => row.id === activityId); }

test('activity details can be edited by their host after completion; other users and identity changes are rejected', async () => {
  const store = await fixture();
  const before = await activity(store);
  await assert.rejects(store.updateActivity(activityId, { title: 'New title' }, before.updated_at), /host/);
  asHost(store);
  store.state.activities.find(row => row.id === activityId).status = 'completed';
  const result = await store.updateActivity(activityId, { title: '  New title  ', description: '  Bring a flask.  ' }, before.updated_at);
  assert.equal(result.title, 'New title'); assert.equal(result.description, 'Bring a flask.');
  assert.equal(result.status, 'completed'); assert.equal(result.changed, true);
  assert.notEqual(result.updated_at, before.updated_at);
  await assert.rejects(store.updateActivity(activityId, { creator_id: 'other' }), /details/);
  await assert.rejects(store.updateActivity(activityId, { status: 'open' }), /details/);
  asUser(store, null);
  await assert.rejects(store.updateActivity(activityId, { title: 'No' }), /Sign in/);
});

test('a stale revision rejects an edit without overwriting or sending another notification', async () => {
  const store = await fixture(); asHost(store);
  const before = await activity(store);
  const saved = await store.updateActivity(activityId, { title: 'First edit' }, before.updated_at);
  const count = store.state.activity_notifications.length;
  await assert.rejects(store.updateActivity(activityId, { title: 'Stale edit' }, before.updated_at), error => error.code === '40001');
  assert.equal((await activity(store)).title, saved.title);
  assert.equal(store.state.activity_notifications.length, count);
});

test('whitespace, equivalent times and category reorder are no-op saves with no notification or revision bump', async () => {
  const store = await fixture(); asHost(store);
  await store.updateActivity(activityId, { categories: ['Music', 'Walk'] });
  const before = await activity(store), count = store.state.activity_notifications.length;
  const result = await store.updateActivity(activityId, {
    title: ` ${before.title} `, description: ' ', categories: ['Music', 'Walk', 'Music'],
    category: 'Music', start_time: before.start_time.slice(0, 5), end_time: before.end_time,
  }, before.updated_at);
  assert.equal(result.changed, false); assert.equal(result.updated_at, before.updated_at);
  assert.equal(store.state.activity_notifications.length, count);
  assert.deepEqual(result.categories, ['Walk', 'Music']);
});

test('each real edit notifies the distinct union of likes, joined people and commenters, excluding self, muted and blocked people', async () => {
  const store = await fixture(); asHost(store);
  store.state.participants = ['demo-host-ingrid', 'joined', 'all-three', 'muted', 'blocked-host', 'blocked-recipient'].map(user_id => ({ activity_id: activityId, user_id, status: 'joined' }));
  store.state.participants.push({ activity_id: activityId, user_id: 'left-only', status: 'left' });
  store.state.activity_likes = ['liked', 'all-three', 'muted', 'blocked-host'].map(user_id => ({ activity_id: activityId, user_id }));
  store.state.activity_comments = ['commented', 'all-three', 'all-three'].map((author_id, i) => ({ id: `comment-${i}`, activity_id: activityId, author_id }));
  store.state.activity_comment_preferences = [{ activity_id: activityId, user_id: 'muted', muted: true }];
  store.state.blocked_users = [{ blocker_id: 'demo-host-ingrid', blocked_id: 'blocked-host' }, { blocker_id: 'blocked-recipient', blocked_id: 'demo-host-ingrid' }];
  const saved = await store.updateActivity(activityId, { city: 'Bergen', meeting_spot: 'Bridge', activity_date: '2027-03-04', start_time: '16:30', end_time: '17:45' });
  const notes = store.state.activity_notifications;
  assert.deepEqual(notes.map(note => note.user_id).sort(), ['all-three', 'commented', 'joined', 'liked']);
  assert.equal(new Set(notes.map(note => note.event_id)).size, 1);
  for (const note of notes) {
    assert.equal(note.kind, 'activity_updated'); assert.equal(note.comment_id, null);
    assert.equal(note.created_at, saved.updated_at);
    assert.deepEqual(note.change_fields, ['activity_date', 'city', 'end_time', 'meeting_spot', 'start_time']);
    assert.match(note.summary, /date/); assert.match(note.summary, /location/); assert.match(note.summary, /time/);
  }
  for (const id of ['liked', 'commented']) {
    asUser(store, id); assert.equal((await store.listNotifications()).length, 1);
  }
});

test('liking and unliking is idempotent, persists count/state and controls future edit notifications without joining', async () => {
  const store = await fixture(); asUser(store, 'visitor');
  const participants = store.state.participants.length;
  assert.deepEqual(await store.setActivityLiked(activityId, true), { liked_by_me: true, like_count: 1 });
  assert.deepEqual(await store.setActivityLiked(activityId, true), { liked_by_me: true, like_count: 1 });
  assert.equal(store.state.participants.length, participants);
  assert.equal((await activity(store)).liked_by_me, true);
  asHost(store); await store.updateActivity(activityId, { title: 'Changed once' });
  asUser(store, 'visitor'); assert.equal((await store.listNotifications()).length, 1);
  assert.deepEqual(await store.setActivityLiked(activityId, false), { liked_by_me: false, like_count: 0 });
  assert.deepEqual(await store.setActivityLiked(activityId, false), { liked_by_me: false, like_count: 0 });
  assert.equal((await store.listNotifications()).length, 0);
  asHost(store); await store.updateActivity(activityId, { title: 'Changed again' });
  asUser(store, 'visitor'); assert.equal((await store.listNotifications()).length, 0);
  await store.setActivityLiked(activityId, true);
  assert.equal((await store.listNotifications()).length, 0, 're-liking does not resurrect old notices');
});

test('unlike preserves update notices for commenters; removing their last interest clears notices', async () => {
  const store = await fixture(); asUser(store, 'visitor');
  const comment = await store.addActivityComment(activityId, 'Interested');
  await store.setActivityLiked(activityId, true);
  asHost(store); await store.updateActivity(activityId, { description: 'New details' });
  asUser(store, 'visitor'); await store.setActivityLiked(activityId, false);
  assert.equal((await store.listNotifications()).length, 1);
  await store.deleteActivityComment(comment.id);
  assert.equal((await store.listNotifications()).length, 0);
});

test('nonparticipants can mute updates and comment fanout still excludes people who only like or comment', async () => {
  const store = await fixture(); asUser(store, 'visitor');
  await store.setActivityLiked(activityId, true); await store.setActivityMuted(activityId, true);
  asHost(store); await store.updateActivity(activityId, { title: 'Muted edit' });
  asUser(store, 'visitor'); assert.equal((await store.listNotifications()).length, 0);
  await store.setActivityMuted(activityId, false);
  asHost(store); await store.addActivityComment(activityId, 'Hello joined people');
  asUser(store, 'visitor'); assert.equal((await store.listNotifications()).length, 0);
});

test('comment and edit read cutoffs stay separate and preserve newer revisions', async () => {
  const store = await fixture(); asHost(store);
  const first = await store.updateActivity(activityId, { description: 'First' });
  const comment = await store.addActivityComment(activityId, 'Hello');
  const second = await store.updateActivity(activityId, { description: 'Second' }, first.updated_at);
  asUser(store, 'demo-user'); await store.markActivityCommentsRead(activityId, second.updated_at);
  let notes = await store.listNotifications();
  assert.equal(notes.length, 2); assert.ok(notes.every(note => note.kind === 'activity_updated'));
  await store.markActivityUpdatesRead(activityId, first.updated_at);
  notes = await store.listNotifications(); assert.equal(notes.length, 1); assert.equal(notes[0].created_at, second.updated_at);
  await store.markActivityUpdatesRead(activityId, second.updated_at);
  assert.equal((await store.listNotifications()).length, 0);
  assert.ok(store.state.activity_notifications.find(note => note.comment_id === comment.id && note.user_id === 'demo-user').read_at);
});

test('invalid edits and shrinking below attendance do not mutate details or send updates', async () => {
  const store = await fixture(); asHost(store);
  for (const input of [{ title: ' ' }, { description: 'x'.repeat(2001) }, { activity_date: '2027-02-30' }, { start_time: '18:30' },
    { categories: ['#invalid'] }, { categories: ['x'.repeat(31)] }, { categories: [] }, { max_people: 1 }, { is_phone_call: 'false' }, { max_people: '3' }]) {
    await assert.rejects(store.updateActivity(activityId, input));
  }
  store.state.participants.push({ activity_id: activityId, user_id: 'third', status: 'joined' });
  await assert.rejects(store.updateActivity(activityId, { max_people: 2 }), /people already joined/);
  assert.equal(store.state.activity_notifications.length, 0);
  assert.equal((await activity(store)).max_people, 4);
});

test('category-only changes work including Phone Call as a normal category', async () => {
  const store = await fixture(); asHost(store);
  const result = await store.updateActivity(activityId, { category: 'Music' });
  assert.deepEqual(result.categories, ['Music']); assert.equal(result.category, 'Music');
  store.state.participants[0].checked_in_at = new Date().toISOString();
  const updated = await store.updateActivity(activityId, { categories: ['Phone Call'] });
  assert.deepEqual(updated.categories, ['Phone Call']);
  assert.equal((await activity(store)).is_phone_call, false);
});

test('live edits preserve conflict errors and read exact update revision without marking comments', async () => {
  const store = new LiveStore(); store.user = { id: 'host' };
  const revision = '2026-12-20T12:00:00.123456+00:00', calls = [];
  let failure = null;
  store.supabase = { rpc: async (name, args) => {
    calls.push({ name, args }); return { data: { id: activityId, updated_at: revision }, error: failure };
  } };
  const result = await store.updateActivity(activityId, { title: 'Same title' }, revision);
  assert.equal(result.changed, false);
  await store.markActivityUpdatesRead(activityId, revision);
  assert.deepEqual(calls, [
    { name: 'update_activity', args: { p_activity_id: activityId, p_changes: { title: 'Same title' }, p_expected_updated_at: revision } },
    { name: 'mark_activity_updates_read', args: { p_activity_id: activityId, p_through_created_at: revision } },
  ]);
  failure = { code: '40001', message: 'This activity changed. Reload it before saving.' };
  await assert.rejects(store.updateActivity(activityId, { title: 'New' }, revision), error => error === failure);
});

test('live likes tolerate duplicate inserts and use authoritative counts and current-user state', async () => {
  const store = new LiveStore(); store.user = { id: 'me' }; store.profile = { id: 'me' };
  const likes = new Set(), calls = [];
  store.supabase = { from(table) {
    const filters = {};
    return {
      insert(row) { assert.deepEqual(row, { activity_id: activityId, user_id: 'me' }); const exists = likes.has('me'); likes.add('me'); return Promise.resolve({ error: exists ? { code: '23505' } : null }); },
      delete() { this.deleting = true; return this; }, select() { return this; },
      eq(key, value) { filters[key] = value; return this; },
      maybeSingle() {
        assert.equal(filters.activity_id, activityId);
        if (table === 'activity_like_counts') return Promise.resolve({ data: { like_count: likes.size + 2 }, error: null });
        assert.equal(filters.user_id, 'me'); return Promise.resolve({ data: likes.has('me') ? { activity_id: activityId } : null, error: null });
      },
      then(resolve) { calls.push({ ...filters }); assert.equal(this.deleting, true); likes.delete(filters.user_id); return Promise.resolve({ error: null }).then(resolve); },
    };
  } };
  assert.deepEqual(await store.setActivityLiked(activityId, true), { liked_by_me: true, like_count: 3 });
  assert.deepEqual(await store.setActivityLiked(activityId, true), { liked_by_me: true, like_count: 3 });
  assert.deepEqual(await store.setActivityLiked(activityId, false), { liked_by_me: false, like_count: 2 });
  assert.deepEqual(calls, [{ activity_id: activityId, user_id: 'me' }]);
});

test('change summaries collapse location and legacy category duplicates', () => {
  assert.equal(activityChangeSummary(['city', 'meeting_spot', 'meeting_lat', 'meeting_lng', 'categories', 'category']), 'Changed location and categories');
});

test('meeting pins are saved independently of location text and only actual pin changes notify', async () => {
  const store = await fixture(); asHost(store);
  const before = await activity(store);
  const pinned = await store.updateActivity(activityId, { meeting_lat: 59.9139, meeting_lng: 10.7522 }, before.updated_at);
  assert.equal(pinned.city, before.city); assert.equal(pinned.meeting_spot, before.meeting_spot);
  assert.equal((await activity(store)).meeting_lat, 59.9139);
  assert.equal(store.state.activity_notifications[0].summary, 'Changed location');
  assert.deepEqual(store.state.activity_notifications[0].change_fields, ['meeting_lat', 'meeting_lng']);
  const count = store.state.activity_notifications.length;
  const same = await store.updateActivity(activityId, { meeting_lat: 59.9139, meeting_lng: 10.7522 }, pinned.updated_at);
  assert.equal(same.changed, false); assert.equal(store.state.activity_notifications.length, count);
  for (const input of [{ meeting_lat: null }, { meeting_lat: 91, meeting_lng: 10 }, { meeting_lat: 59, meeting_lng: -181 }, { meeting_lat: NaN }, { meeting_lng: '10' }]) {
    await assert.rejects(store.updateActivity(activityId, input), /location pin|Invalid value/);
  }
  const cleared = await store.updateActivity(activityId, { meeting_lat: null, meeting_lng: null }, pinned.updated_at);
  assert.equal(cleared.meeting_lat, null); assert.equal(cleared.meeting_lng, null); assert.equal(cleared.city, before.city);
  assert.equal(store.state.activity_notifications.length, count * 2);
});

test('creating an activity persists its description and optional pin; resetting demo removes likes and update notices', async () => {
  const store = await fixture();
  const created = await store.createActivity({ title: 'Walk', description: 'Bring water', city: 'Oslo', meeting_spot: 'Park',
    meeting_lat: 59.9, meeting_lng: 10.7, categories: ['Walk'], activity_date: '2027-01-02', start_time: '12:00', end_time: '13:00', max_people: 4 });
  assert.equal(created.description, 'Bring water'); assert.equal(created.meeting_lat, 59.9); assert.ok(created.updated_at);
  await store.setActivityLiked(activityId, true); asHost(store); await store.updateActivity(activityId, { title: 'Updated' });
  assert.ok(store.state.activity_likes.length); assert.ok(store.state.activity_notifications.length);
  await store.deleteAccount(); await store.listActivities();
  assert.deepEqual(store.state.activity_likes, []); assert.deepEqual(store.state.activity_notifications, []);
  assert.ok(!store.state.activities.some(row => row.id === created.id));
});

test('creating and editing overnight activities persists exact next-day end times', async () => {
  const store = await fixture();
  const created = await store.createActivity({
    title: 'Late sauna', description: 'Past midnight', city: 'Oslo', meeting_spot: 'Dock',
    categories: ['Sauna'], activity_date: '2027-01-02', start_time: '23:30', end_time: '01:00', max_people: 4,
  });
  assert.equal(created.start_time, '23:30:00');
  assert.equal(created.end_time, '01:00:00');
  const updated = await store.updateActivity(created.id, { start_time: '23:59', end_time: '00:00' }, created.updated_at);
  assert.equal(updated.start_time, '23:59:00');
  assert.equal(updated.end_time, '00:00:00');
  await assert.rejects(store.updateActivity(created.id, { start_time: '23:30', end_time: '23:30' }, updated.updated_at), /different from start time/);
});
