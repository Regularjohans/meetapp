import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = (await readFile(new URL('../supabase/functions/delete-account/index.ts', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '');

function fixture({ partsError = null, flagsError = null, storageError = null, reportsError = null, evidenceListError = null, evidenceRemoveError = null, evidenceRows = [], evidenceFiles = [], authorized = true, revokeError = null, signOutError = null, manualRevocation = false, googleRevocationError = null, googleManualRevocation = false } = {}) {
  let handler, deleted = false;
  const removed = [];
  const evidenceListOffsets = [];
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
        list: async (prefix, { limit, offset }) => {
          if (bucket !== 'report-evidence') return { data: [], error: null };
          assert.equal(prefix, 'test-user');
          evidenceListOffsets.push(offset);
          return { data: evidenceFiles.slice(offset, offset + limit), error: evidenceListError };
        },
        remove: async (paths) => {
          removed.push(...paths);
          return { error: bucket === 'report-evidence' ? evidenceRemoveError : storageError };
        },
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
  return { handler, removed, evidenceListOffsets, wasDeleted: () => deleted };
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

test('account deletion ignores foreign and malformed report screenshot paths', async () => {
  const unownedPaths = [
    'different-user/private-evidence.png',
    'test-user-extra/private-evidence.png',
    'test-user/../different-user/private-evidence.png',
    'test-user/nested/evidence.png',
    'test-user/..',
    'test-user/.',
    'test-user/',
    'test-user/..\\different-user\\evidence.png',
  ];
  const f = fixture({
    evidenceRows: [
      ...unownedPaths.map((screenshot_path) => ({ screenshot_path })),
      { screenshot_path: 'test-user/owned.png' },
    ],
    evidenceFiles: [{ name: 'orphan.jpg' }, { name: '../different-user/evidence.png' }],
  });
  const response = await f.handler(new Request('https://example.com/delete-account', { method: 'POST' }));
  assert.equal(response.status, 200);
  assert.equal(f.wasDeleted(), true);
  assert.deepEqual(f.removed, ['normal.jpg', 'test-user/owned.png', 'test-user/orphan.jpg']);
});

test('account deletion removes owned orphan screenshots across storage list pages', async () => {
  const evidenceFiles = Array.from({ length: 205 }, (_, i) => ({ name: `orphan-${i}.png` }));
  const f = fixture({ evidenceFiles });
  const response = await f.handler(new Request('https://example.com/delete-account', { method: 'POST' }));
  assert.equal(response.status, 200);
  assert.equal(f.wasDeleted(), true);
  assert.deepEqual(f.evidenceListOffsets, [0, 100, 200]);
  assert.deepEqual(f.removed, ['normal.jpg', ...evidenceFiles.map((item) => `test-user/${item.name}`)]);
});

for (const failure of ['reportsError', 'evidenceListError', 'evidenceRemoveError']) {
  test(`account deletion stops before auth deletion when ${failure} occurs`, async () => {
    const f = fixture({ [failure]: new Error('Unavailable'), evidenceFiles: [{ name: 'orphan.jpg' }] });
    const response = await f.handler(new Request('https://example.com/delete-account', { method: 'POST' }));
    assert.equal(response.status, 500);
    assert.equal(f.wasDeleted(), false);
  });
}

test('missing Google token does not block deleting the actual account', async () => {
  const f=fixture({googleManualRevocation:true});
  const response=await f.handler(new Request('https://example.com/delete-account',{method:'POST'}));
  assert.deepEqual(await response.json(),{deleted:true,googleManualRevocation:true});
  assert.equal(f.wasDeleted(),true);
});
