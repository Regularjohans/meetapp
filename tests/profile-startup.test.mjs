import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveStore } from '../public/js/live-store.js';

const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

function fixture({ lookup, insert, existing } = {}) {
  const store = new LiveStore();
  store.user = { id: 'new-user', user_metadata: { full_name: 'Alex' } };
  const calls = [];
  store.supabase = {
    auth: { getUser: assert.fail, getSession: assert.fail },
    from(table) {
      const query = { select() { return this; }, eq(column, value) { this.id = value; return this; },
        maybeSingle() { calls.push(['lookup', this.id]); return lookup?.() ?? Promise.resolve({ data: null }); },
        single() { return this.inserted ? (insert?.(this.inserted) ?? Promise.resolve({ data: this.inserted })) : Promise.resolve({ data: existing }); },
        insert(row) { calls.push(['insert', table, row]); this.inserted = row; return this; },
        upsert(row) { calls.push(['write', table, row]); return Promise.resolve({ error: null }); },
      };
      return query;
    },
  };
  return { store, calls };
}

test('session-based UI routing does not require an Auth network request', async () => {
  const { store } = fixture();
  assert.equal((await store.getSessionUser()).id, 'new-user');
  store.user = null;
  assert.equal(await store.getSessionUser(), null);
});

test('a first join waits for shared account setup while session reads remain immediate', async () => {
  const wait = deferred();
  const { store, calls } = fixture({ lookup: () => wait.promise });
  const profile = store.getProfile();
  const joining = store.joinActivity('walk');
  assert.equal((await store.getSessionUser()).id, 'new-user');
  assert.deepEqual(calls, [['lookup', 'new-user']]);
  wait.resolve({ data: null });
  await Promise.all([profile, joining]);
  assert.deepEqual(calls.map(c => c[0]), ['lookup', 'insert', 'write']);
  assert.equal(calls[1][1], 'profiles');
  assert.equal(calls[2][1], 'participants');
});

test('profile setup retries after a failed lookup without signing out or writing early', async () => {
  let offline = true;
  const { store, calls } = fixture({ lookup: async () => offline ? { error: new Error('Offline') } : { data: { id: 'new-user' } } });
  await assert.rejects(store.joinActivity('walk'), /Offline/);
  assert.equal((await store.getSessionUser()).id, 'new-user');
  assert.equal(calls.some(c => c[0] === 'write'), false);
  offline = false;
  await store.joinActivity('walk');
  assert.equal(calls.filter(c => c[0] === 'write').length, 1);
});

test('another device creating the profile first does not break sign-in', async () => {
  const { store } = fixture({ insert: async () => ({ error: { code: '23505' } }), existing: { id: 'new-user', display_name: 'Existing name' } });
  assert.equal((await store.getProfile()).display_name, 'Existing name');
  assert.equal(store.profile.display_name, 'Existing name');
});

test('a pending old-account lookup cannot populate a new profile or submit a join', async () => {
  const wait = deferred();
  const { store, calls } = fixture({ lookup: () => wait.promise });
  const joining = store.joinActivity('walk');
  store.user = { id: 'other-user' };
  wait.resolve({ data: { id: 'new-user' } });
  await assert.rejects(joining, /sign-in changed/);
  assert.equal(store.profile, null);
  assert.equal(calls.some(c => c[0] === 'write'), false);
});
