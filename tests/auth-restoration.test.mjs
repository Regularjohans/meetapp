import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { LiveStore } from '../public/js/live-store.js';

afterEach(() => { delete globalThis.window; });

const user = { id: 'restoration-fixture-user', app_metadata: { provider: 'google' } };
const session = (value = user) => ({ data: { session: value ? { user: value } : null }, error: null });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

function fixture(read) {
  globalThis.window = { location: { search: '', hash: '' } };
  const store = new LiveStore();
  const calls = { reads: 0, subscriptions: 0, profileReads: 0 };
  let listener;
  store.supabase = {
    auth: {
      getSession: async () => { calls.reads++; return read(calls.reads); },
      onAuthStateChange(callback) { calls.subscriptions++; listener = callback; return { data: { subscription: { unsubscribe() {} } } }; },
      signOut: assert.fail,
      getUser: assert.fail,
    },
    from() { calls.profileReads++; return { select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ data: { id: store.user.id } }) }; },
  };
  return { store, calls, emit: (event, next) => listener(event, next ? { user: next } : null) };
}

for (const code of ['refresh_token_not_found', 'refresh_token_already_used', 'session_expired', 'session_not_found']) {
  test(`${code}: confirmed absent session returns to sign-in without signing out other devices`, async () => {
    const { store, calls } = fixture(n => n === 1 ? { error: { name: 'AuthApiError', code, status: 400 } } : session(null));
    assert.equal(await store.init(), null);
    assert.equal(calls.reads, 2);
  });
}

test('missing session thrown repeatedly by the SDK does not trap the app in a retry loop', async () => {
  const { store, calls } = fixture(() => { throw Object.assign(new Error('Fixture missing session'), { name: 'AuthSessionMissingError' }); });
  assert.equal(await store.init(), null);
  assert.equal(calls.reads, 2);
  assert.equal(calls.profileReads, 0);
});

test('terminal refresh error rereads a newer SDK session instead of clearing it', async () => {
  const { store } = fixture(n => n === 1 ? { error: { code: 'refresh_token_already_used' } } : session());
  assert.equal((await store.init()).id, user.id);
});

for (const error of [
  { name: 'AuthRetryableFetchError', status: 0 },
  { name: 'AuthRetryableFetchError', status: 503 },
  { name: 'AbortError' },
  { name: 'LockAcquireTimeoutError' },
  { name: 'AuthApiError', code: 'request_timeout', status: 504 },
  { name: 'AuthApiError', status: 401 },
  new Error('Unknown fixture failure'),
]) test(`${error.name}/${error.status || error.code || 'unknown'}: retryable failures preserve the account and allow a later retry`, async () => {
  const { store, calls } = fixture(n => n === 1 ? { error } : session());
  store.user = user;
  await assert.rejects(store.init(), failure => failure.code === 'SESSION_RESTORE_RETRYABLE' && failure.retryable === true);
  assert.equal(store.user, user);
  assert.equal(calls.reads, 1);
  assert.equal((await store.init()).id, user.id);
  assert.equal(calls.subscriptions, 1);
});

test('concurrent startup calls share one restore and auth subscription', async () => {
  const wait = deferred();
  const { store, calls } = fixture(() => wait.promise);
  const first = store.init(), second = store.init();
  await Promise.resolve();
  assert.equal(calls.reads, 1);
  wait.resolve(session());
  assert.deepEqual(await Promise.all([first, second]), [user, user]);
  assert.equal(calls.subscriptions, 1);
});

test('ambiguous INITIAL_SESSION(null) during an outage cannot sign the user out', async () => {
  const wait = deferred();
  const { store, emit } = fixture(() => wait.promise);
  store.user = user;
  const restoring = store.init();
  emit('INITIAL_SESSION', null);
  wait.resolve({ error: { name: 'AuthRetryableFetchError' } });
  await assert.rejects(restoring, { code: 'SESSION_RESTORE_RETRYABLE' });
  assert.equal(store.user, user);
});

for (const next of [null, { id: 'other-fixture-user' }]) test(`newer ${next ? 'sign-in' : 'sign-out'} wins over a stale restore snapshot`, async () => {
  const wait = deferred();
  const { store, emit } = fixture(() => wait.promise);
  const restoring = store.init();
  emit(next ? 'SIGNED_IN' : 'SIGNED_OUT', next);
  wait.resolve(session());
  assert.equal(await restoring, next);
  assert.equal(store.user, next);
});

test('unknown failure after a terminal error stays retryable instead of guessing signed-out', async () => {
  const { store } = fixture(n => n === 1 ? { error: { code: 'session_expired' } } : { error: { name: 'AuthRetryableFetchError' } });
  await assert.rejects(store.init(), { code: 'SESSION_RESTORE_RETRYABLE' });
});
