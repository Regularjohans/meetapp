import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { DemoStore } from '../public/js/demo-store.js';
import { LiveStore } from '../public/js/live-store.js';

afterEach(() => { delete globalThis.localStorage; });
async function demo() {
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  const store = new DemoStore(); await store.init();
  store.state.public_moments = [
    { id: 'own', author_id: 'demo-user', activity_id: 'meetup', participant_ids: ['demo-user', 'partner'], is_published: true },
    { id: 'other', author_id: 'partner', activity_id: 'other-meetup', participant_ids: ['demo-user', 'partner'], is_published: true },
  ];
  store.state.activity_notifications = [{ id: 'own-note', post_id: 'own' }, { id: 'other-note', post_id: 'other' }, { id: 'comment', activity_id: 'meetup' }];
  return store;
}

test('author removal deletes only the post and its notifications, preserving meetup data', async () => {
  const store = await demo(), activities = structuredClone(store.state.activities), participants = structuredClone(store.state.participants);
  assert.deepEqual(await store.deletePublicMoment('own'), { id: 'own' });
  assert.deepEqual(store.state.public_moments.map(p => p.id), ['other']);
  assert.deepEqual(store.state.activity_notifications.map(n => n.id), ['other-note', 'comment']);
  assert.deepEqual(store.state.activities, activities); assert.deepEqual(store.state.participants, participants);
  await assert.rejects(store.deletePublicMoment('own'), /unavailable/);
});

test('being a participant does not permit removing another author’s post', async () => {
  const store = await demo(), before = structuredClone(store.state);
  await assert.rejects(store.deletePublicMoment('other'), /author/);
  assert.deepEqual(store.state, before);
  store.state.profile.id = null;
  await assert.rejects(store.deletePublicMoment('own'), /author/);
});

function live(result) {
  const store = new LiveStore(), calls = [];
  store.user = { id: 'author' };
  const query = {
    delete() { calls.push(['delete']); return this; },
    eq(...args) { calls.push(['eq', ...args]); return this; },
    select(...args) { calls.push(['select', ...args]); return this; },
    async maybeSingle() { return result; },
  };
  store.supabase = { from(table) { calls.push(['from', table]); return query; } };
  return { store, calls };
}

test('live removal scopes both post and current author and requires a returned row', async () => {
  const { store, calls } = live({ data: { id: 'post' }, error: null });
  assert.deepEqual(await store.deletePublicMoment('post'), { id: 'post' });
  assert.deepEqual(calls, [['from', 'public_moments'], ['delete'], ['eq', 'id', 'post'], ['eq', 'author_id', 'author'], ['select', 'id']]);
  const missing = live({ data: null, error: null });
  await assert.rejects(missing.store.deletePublicMoment('post'), /unavailable|author/);
});

test('live removal surfaces errors and never sends a signed-out deletion', async () => {
  const denied = Object.assign(new Error('Request failed'), { code: '42501' });
  await assert.rejects(live({ error: denied }).store.deletePublicMoment('post'), denied);
  const { store, calls } = live({ data: { id: 'post' } }); store.user = null;
  await assert.rejects(store.deletePublicMoment('post'), /sign in/i);
  assert.equal(calls.length, 0);
});
