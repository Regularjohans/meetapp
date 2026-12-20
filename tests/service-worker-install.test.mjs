import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

function fixture({ failFetch, failPut } = {}) {
  const listeners = new Map();
  const oldCache = new Map([['./index.html', 'previous shell']]);
  const cachesByName = new Map([['previous-shell', oldCache]]);
  const queued = [];
  const stats = { pendingBodies: 0, completed: 0, fetched: [], puts: [], deleted: [], skipWaiting: 0, claimed: 0 };
  function pump() {
    while (queued.length && stats.pendingBodies < 3) {
      const { asset, resolve, reject } = queued.shift();
      if (asset === failFetch) {
        stats.completed++;
        reject(new Error('Network failure'));
        continue;
      }
      stats.pendingBodies++;
      resolve({ ok: true, status: 200, asset });
    }
  }
  const context = vm.createContext({
    URL, Promise,
    self: {
      location: { href: 'https://app.example/sw.js', origin: 'https://app.example' },
      addEventListener: (name, callback) => listeners.set(name, callback),
      skipWaiting: async () => { stats.skipWaiting++; },
      clients: { claim: async () => { stats.claimed++; } },
    },
    caches: {
      open: async name => {
        if (!cachesByName.has(name)) cachesByName.set(name, new Map());
        const entries = cachesByName.get(name);
        return { put: async (asset, response) => {
          assert.equal(response.asset, asset);
          // Model a network connection that cannot serve another asset until this body is consumed.
          await Promise.resolve();
          stats.pendingBodies--;
          stats.completed++;
          pump();
          if (asset === failPut) throw new Error('Cache write failure');
          entries.set(asset, response);
          stats.puts.push(asset);
        } };
      },
      keys: async () => [...cachesByName.keys()],
      delete: async name => {
        stats.deleted.push({ name, completed: stats.completed, pendingBodies: stats.pendingBodies, queued: queued.length });
        return cachesByName.delete(name);
      },
    },
    fetch: (url, options) => {
      assert.equal(options.cache, 'no-store');
      stats.fetched.push({ asset: `.${url.pathname}`, cacheName: url.searchParams.get('__shell') });
      return new Promise((resolve, reject) => { queued.push({ asset: `.${url.pathname}`, resolve, reject }); pump(); });
    },
  });
  vm.runInContext(`${source}\nself.testAssets = APP_SHELL_ASSETS; self.testCache = CACHE_NAME;`, context);
  const assets = Array.from(context.self.testAssets);
  const cacheName = context.self.testCache;
  async function run(event) {
    let operation;
    listeners.get(event)({ waitUntil: promise => { operation = promise; } });
    let timer;
    try {
      await Promise.race([operation, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Response bodies blocked installation')), 1000); })]);
    } finally { clearTimeout(timer); }
  }
  return { assets, cacheName, stats, cachesByName, oldCache, run };
}

test('service worker consumes shell response bodies while later fetches are queued, then activates the complete shell', async () => {
  const f = fixture();
  await f.run('install');
  assert.equal(f.stats.skipWaiting, 1);
  assert.deepEqual([...f.cachesByName.get(f.cacheName).keys()].sort(), [...f.assets].sort());
  assert.equal(f.stats.completed, f.assets.length);
  assert.equal(f.stats.pendingBodies, 0);
  assert.ok(f.assets.includes('./js/categories.js'));
  assert.ok(f.assets.includes('./js/ui/category-picker.js'));
  assert.ok(f.stats.fetched.every(request => request.cacheName === f.cacheName));
  assert.equal(f.cachesByName.get('previous-shell'), f.oldCache);
  await f.run('activate');
  assert.deepEqual([...f.cachesByName.keys()], [f.cacheName]);
  assert.equal(f.stats.claimed, 1);
});

for (const failure of ['failFetch', 'failPut']) {
  test(`failed shell installation (${failure}) waits for every fetch/write, removes only the incomplete cache and never activates`, async () => {
    const f = fixture({ [failure]: './styles.css' });
    await assert.rejects(f.run('install'), failure === 'failFetch' ? /Network failure/ : /Cache write failure/);
    assert.equal(f.stats.skipWaiting, 0);
    assert.equal(f.stats.claimed, 0);
    assert.equal(f.stats.completed, f.assets.length);
    assert.deepEqual(f.stats.deleted, [{ name: f.cacheName, completed: f.assets.length, pendingBodies: 0, queued: 0 }]);
    assert.deepEqual([...f.cachesByName.keys()], ['previous-shell']);
    assert.equal(f.cachesByName.get('previous-shell'), f.oldCache);
  });
}
