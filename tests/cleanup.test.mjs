import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = (await readFile(new URL('../supabase/functions/cleanup-safety-vault/index.ts', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/, '');

function fixture({ flagError = null, storageError = null, updateError = null, cronValid = false } = {}) {
  let handler;
  const removed = [], updated = [];
  const rows = [
    { id: 'a', activity_id: 'unflagged', checkin_photo_path: 'a/photo.jpg' },
    { id: 'b', activity_id: 'flagged', checkin_photo_path: 'b/photo.jpg' },
  ];
  const admin = {
    rpc: async (name, args) => {
      assert.equal(name, 'verify_safety_cleanup_secret');
      assert.equal(args.candidate, 'test-cron-secret');
      return { data: cronValid, error: null };
    },
    from(table) {
      let isUpdate = false;
      const query = {
        select() { return this; }, not() { return this; },
        lt() { return Promise.resolve({ data: rows }); },
        update() { isUpdate = true; return this; },
        in(field, ids) { if (isUpdate) { updated.push(...ids); return Promise.resolve({ error: updateError }); } return this; },
        eq() { assert.equal(table, 'safety_flags'); return Promise.resolve({ data: [{ activity_id: 'flagged' }], error: flagError }); },
      };
      return query;
    },
    storage: { from: () => ({ remove: async (paths) => { removed.push(...paths); return { error: storageError }; } }) },
  };
  vm.runInNewContext(source, {
    Deno: { env: { get: (name) => ({ SUPABASE_URL: 'https://example.com', SUPABASE_SERVICE_ROLE_KEY: 'test-service-key' })[name] }, serve: (fn) => { handler = fn; } },
    createClient: () => admin, Response, Date, Set, JSON,
  });
  return { handler, removed, updated };
}

function request(authorized = true) {
  return new Request('https://example.com/cleanup', { method: 'POST', headers: authorized ? { Authorization: 'Bearer test-service-key' } : {} });
}

test('cleanup rejects unauthenticated requests without deleting photos', async () => {
  const f = fixture();
  assert.equal((await f.handler(request(false))).status, 401);
  assert.deepEqual(f.removed, []);
});

test('cleanup deletes only expired unflagged photos', async () => {
  const f = fixture();
  const response = await f.handler(request());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { removed: 1 });
  assert.deepEqual(f.removed, ['a/photo.jpg']);
  assert.deepEqual(f.updated, ['a']);
});

test('retention lookup failure cannot delete safety evidence', async () => {
  const f = fixture({ flagError: new Error('Database unavailable') });
  assert.equal((await f.handler(request())).status, 500);
  assert.deepEqual(f.removed, []);
});

test('failed object deletion preserves database references', async () => {
  const f = fixture({ storageError: new Error('Storage unavailable') });
  assert.equal((await f.handler(request())).status, 500);
  assert.deepEqual(f.updated, []);
});

test('failed database cleanup reports failure instead of success', async () => {
  const f = fixture({ updateError: new Error('Database unavailable') });
  assert.equal((await f.handler(request())).status, 500);
});

test('scheduled cleanup accepts only a verified Vault secret', async () => {
  for (const cronValid of [false, true]) {
    const f = fixture({ cronValid });
    const req = new Request('https://example.com/cleanup', {
      method: 'POST', headers: { Authorization: 'Bearer public-anon-jwt', 'x-cron-secret': 'test-cron-secret' },
    });
    assert.equal((await f.handler(req)).status, cronValid ? 200 : 401);
    if (!cronValid) assert.deepEqual(f.removed, []);
  }
});
