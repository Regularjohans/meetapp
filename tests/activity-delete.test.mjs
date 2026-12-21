import test from 'node:test';
import assert from 'node:assert/strict';
import { DemoStore } from '../public/js/demo-store.js';

function createMemoryStorage() {
  const data = new Map();
  return {
    getItem: key => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  };
}

test('host can delete an activity while preserving shared posts and rejecting non-hosts', async () => {
  globalThis.localStorage = createMemoryStorage();
  const store = new DemoStore();
  await store.init();
  const created = await store.createActivity({
    title: 'Evening walk',
    categories: ['Walk'],
    city: 'Oslo',
    meeting_spot: 'Opera roof',
    activity_date: '2026-12-25',
    start_time: '18:00',
    end_time: '19:00',
    max_people: 4,
  });

  await store.addActivityComment(created.id, 'See you there');
  await store.setActivityLiked(created.id, true);

  store.state.public_moments.push({
    id: 'post-keep-1',
    activity_id: created.id,
    activity_title: created.title,
    city: created.city,
    category: 'Walk',
    author_id: store.state.profile.id,
    author_name: 'Alex',
    reflection: 'Great walk!',
    photo_data_url: null,
    participant_names: 'Alex',
    participant_ids: [],
    approved_by: [store.state.profile.id],
    is_published: true,
    content_revision: 1,
    created_at: new Date().toISOString(),
  });

  const savedId = store.state.profile.id;
  store.state.profile.id = 'other-user';
  await assert.rejects(store.deleteActivity(created.id), /not its host/);

  store.state.profile.id = savedId;
  await store.deleteActivity(created.id);

  assert.equal(store.state.activities.some(a => a.id === created.id), false);
  assert.equal(store.state.activity_comments.some(c => c.activity_id === created.id), false);
  assert.equal(store.state.activity_likes.some(l => l.activity_id === created.id), false);
  assert.equal(store.state.public_moments.some(m => m.id === 'post-keep-1'), true);
});
