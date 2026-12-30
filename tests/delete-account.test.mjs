import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = (await readFile(new URL('../supabase/functions/delete-account/index.ts', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '');

function fixture({ partsError = null, flagsError = null, storageError = null, reportsError = null, evidenceListError = null, evidenceRows = [], evidenceFiles = [], authorized = true, revokeError = null, signOutError = null, manualRevocation = false, googleRevocationError = null, googleManualRevocation = false } = {}) {
  let handler, deleted = false;
  const removed = [];
  const admin = {
    from(table) {
      const query = {
        select() { return this; }, in() { return this; },
        eq() {
          if (table === 'participants' || table === 'content_reports') return this;
          return Promise.resolve({ data: [{ activity_id: 'flagged' }], error: flagsError });
        },
        not() {
          if (table === 'content_reports') return Promise.resolve({ error: reportsError, data: evidenceRows });
          return Promise.resolve({ error: partsError, data: [
            { activity_id: 'normal', checkin_photo_path: 'normal.jpg' },
            { activity_id: 'flagged', checkin_photo_path: 'flagged.jpg' },
          ] });
        },
      };
      return query;
    },
    storage: {
      from: (bucket) => ({
        list: async () => bucket === 'report-evidence' ? { data: evidenceFiles, error: evidenceListError } : { data: [], error: null },
        remove: async (paths) => { removed.push(...paths); return { error: storageError }; },
      }),
    },
    auth: { admin: { signOut: async () => ({ error: signOutError }), deleteUser: async () => { deleted = true; return { error: null }; } } },
  };
  const userClient = { auth: { getUser: async () => ({ data: { user: authorized ? { id: 'test-user' } : null } }) } };
  vm.runInNewContext(source, {
    Deno: { env: { get: (name) => ({ SUPABASE_URL: 'https://example.com', SUPABASE_SERVICE_ROLE_KEY: 'test-service', SUPABASE_ANON_KEY: 'test-anon' })[name] }, serve: (fn) => { handler = fn; } },
    createClient: (url, key) => key === 'test-anon' ? userClient : admin,
    revokeGoogleSignIn: async () => { if (googleRevocationError) throw googleRevocationError; return { manualRevocation: googleManualRevocation }; },
    revokeAppleSignIn: async () => { if (revokeError) throw revokeError; return { manualRevocation }; },
    Response, Set, JSON,
  });
  return { handler, removed, wasDeleted: () => deleted };
}

for (const failure of ['partsError', 'flagsError', 'storageError']) {
  test(`account deletion aborts when ${failure} occurs`, async () => {
    const f = fixture({ [failure]: new Error('Unavailable') });
    const response = await f.handler(new Request('https://example.com/delete-account', { method: 'POST' }));
    assert.equal(response.status, 500);
    assert.equal(f.wasDeleted(), false);
    if (failure !== 'storageError') assert.deepEqual(f.removed, []);
  });
}

test('successful account deletion preserves flagged photos', async () => {
  const f = fixture();
  const response = await f.handler(new Request('https://example.com/delete-account', { method: 'POST' }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { deleted: true });
  assert.equal(f.wasDeleted(), true);
  assert.deepEqual(f.removed, ['normal.jpg']);
});

test('account deletion rejects unauthenticated callers', async () => {
  const f = fixture({ authorized: false });
  assert.equal((await f.handler(new Request('https://example.com/delete-account', { method: 'POST' }))).status, 401);
  assert.equal(f.wasDeleted(), false);
});

test('read-only requests cannot delete an account', async () => {
  const f = fixture();
  assert.equal((await f.handler(new Request('https://example.com/delete-account'))).status, 405);
  assert.equal(f.wasDeleted(), false);
});

for (const failure of ['revokeError', 'signOutError', 'googleRevocationError']) {
  test(`account deletion reports ${failure} and permits a retry`, async () => {
    const f = fixture({ [failure]: new Error('Unavailable') });
    const response = await f.handler(new Request('https://example.com/delete-account', { method: 'POST' }));
    assert.equal(response.status, 500);
    assert.equal(f.wasDeleted(), false);
  });
}

test('legacy Apple accounts can delete data and receive manual revocation instructions', async () => {
  const f = fixture({ manualRevocation: true });
  const response = await f.handler(new Request('https://example.com/delete-account', { method: 'POST' }));
  assert.deepEqual(await response.json(), { deleted: true, appleManualRevocation: true });
  assert.equal(f.wasDeleted(), true);
});


test('successful account deletion removes private report-evidence screenshots too', async () => {
  const f = fixture({
    evidenceRows: [{ screenshot_path: 'test-user/report-1.png' }],
    evidenceFiles: [{ name: 'report-1.png' }, { name: 'orphan.jpg' }],
  });
  const response = await f.handler(new Request('https://example.com/delete-account', { method: 'POST' }));
  assert.equal(response.status, 200);
  assert.equal(f.wasDeleted(), true);
  assert.deepEqual(f.removed, ['normal.jpg', 'test-user/report-1.png', 'test-user/orphan.jpg']);
});

test('missing Google token does not block deleting the actual account', async () => {
  const f=fixture({googleManualRevocation:true});
  const response=await f.handler(new Request('https://example.com/delete-account',{method:'POST'}));
  assert.deepEqual(await response.json(),{deleted:true,googleManualRevocation:true});
  assert.equal(f.wasDeleted(),true);
});
