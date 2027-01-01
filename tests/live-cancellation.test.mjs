import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveStore } from '../public/js/live-store.js';

function fixture(result = { data: { id: 'plan', status: 'ended_early' }, error: null }) {
  const store = new LiveStore();
  store.user = { id: 'host' };
  store.profile = { id: 'host', display_name: 'Host' };
  const calls = [];
  store.supabase = { rpc: async (name, args) => { calls.push({ name, args }); return result; } };
  return { store, calls };
}

test('live cancellation requires sign-in before contacting the backend', async () => {
  const { store, calls } = fixture();
  store.user = null;
  await assert.rejects(store.cancelActivity('plan', { message: 'Sorry!' }), /sign in/i);
  assert.equal(calls.length, 0);
});

test('live cancellation sends one atomic RPC with a trimmed optional message', async () => {
  const data = { id: 'plan', status: 'ended_early', cancelled_at: '2027-01-01T12:00:00Z',
    cancellation_message: 'Sorry, something came up.', cancellation_comment_id: 'host-comment' };
  const { store, calls } = fixture({ data, error: null });
  assert.deepEqual(await store.cancelActivity('plan', { message: '  Sorry, something came up.  ' }), data);
  await store.cancelActivity('another-plan');
  assert.deepEqual(calls, [
    { name: 'cancel_activity', args: { p_activity_id: 'plan', p_message: 'Sorry, something came up.' } },
    { name: 'cancel_activity', args: { p_activity_id: 'another-plan', p_message: '' } },
  ]);
});

test('live cancellation validates the explanation limit before issuing a write', async () => {
  const { store, calls } = fixture();
  await assert.rejects(store.cancelActivity('plan', { message: 'x'.repeat(1001) }), /1,000/);
  assert.equal(calls.length, 0);
  await store.cancelActivity('plan', { message: ` ${'x'.repeat(1000)} ` });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].args.p_message.length, 1000);
});

test('live cancellation preserves backend permission and persistence errors for the caller', async () => {
  for (const error of [{ code: '42501', message: 'Only the host can cancel.' },
    { code: 'XX000', message: 'Could not save cancellation comment.' }]) {
    const { store, calls } = fixture({ data: null, error });
    await assert.rejects(store.cancelActivity('plan'), observed => observed === error);
    assert.equal(calls.length, 1);
  }
});

test('live activity reads select and retain all cancellation metadata and participant membership', async () => {
  const store = new LiveStore();
  store.user = { id: 'guest' };
  const activity = { id: 'plan', creator_id: 'host', title: 'Run in the park', category: 'Running',
    status: 'ended_early', cancelled_at: '2027-01-01T12:00:00Z',
    cancellation_message: 'We will try tomorrow.', cancellation_comment_id: 'host-comment' };
  const rows = {
    activities: [activity], activity_participant_counts: [{ activity_id: 'plan', participant_count: 2 }],
    participants: [{ activity_id: 'plan', user_id: 'guest', status: 'joined', profile: { display_name: 'Guest' } }],
    activity_comments: [{ activity_id: 'plan', author_id: 'host' }],
  };
  const selections = new Map();
  store.supabase = {
    from(table) {
      const query = {
        select(columns) { selections.set(table, columns); return query; },
        is() { return query; }, eq() { return query; }, order() { return query; },
        then(resolve, reject) { return Promise.resolve({ data: rows[table] || [], error: null }).then(resolve, reject); },
      };
      return query;
    },
  };
  const [loaded] = await store.listActivities();
  for (const field of ['cancelled_at', 'cancellation_message', 'cancellation_comment_id']) {
    assert.ok(selections.get('activities').split(',').map(value => value.trim()).includes(field), `selects ${field}`);
    assert.equal(loaded[field], activity[field]);
  }
  assert.equal(loaded.my_participation.user_id, 'guest');
  assert.equal(loaded.my_participation.status, 'joined');
  assert.equal(loaded.comment_count, 1);
});
