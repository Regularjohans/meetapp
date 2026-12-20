import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = (await readFile(new URL('../.github/scripts/verify-testflight-build.mjs', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '');
async function verify({ automatic = true, state = 'IN_BETA_TESTING', wrongApp = false } = {}) {
  const requests = [];
  let assigned = false;
  let saved;
  class SignJWT {
    setProtectedHeader() { return this; }
    setIssuer() { return this; }
    setAudience() { return this; }
    setIssuedAt() { return this; }
    setExpirationTime() { return this; }
    async sign() { return 'fixture-token'; }
  }
  const fetch = async (url, options) => {
    requests.push({ url: String(url), method: options.method, body: options.body });
    let data;
    if (url.pathname === '/v1/apps') {
      assert.equal(url.searchParams.get('filter[bundleId]'), 'app.wannajoin.mobile');
      data = [{ id: 'app-id', attributes: { bundleId: wrongApp ? 'another.app' : 'app.wannajoin.mobile' } }];
    } else if (url.pathname === '/v1/apps/app-id/betaGroups') {
      data = [{ id: 'internal-group', attributes: { name: 'Internal Testers', isInternalGroup: true, hasAccessToAllBuilds: automatic } }];
    } else if (url.pathname === '/v1/builds') {
      assert.equal(url.searchParams.get('filter[app]'), 'app-id');
      assert.equal(url.searchParams.get('filter[version]'), '10');
      assert.equal(url.searchParams.get('filter[preReleaseVersion.version]'), '1.0');
      assert.equal(url.searchParams.get('filter[preReleaseVersion.platform]'), 'IOS');
      data = [{ id: 'build10', attributes: { version: '10', processingState: 'VALID', expired: false } }];
    } else if (url.pathname === '/v1/builds/build10/buildBetaDetail') {
      data = { attributes: { internalBuildState: state } };
    } else if (url.pathname === '/v1/betaGroups/internal-group/relationships/builds') {
      assert.equal(automatic, false, 'Automatic internal groups must never receive manual assignment requests');
      if (options.method === 'POST') {
        assert.deepEqual(JSON.parse(options.body), { data: [{ type: 'builds', id: 'build10' }] });
        assigned = true;
      }
      data = assigned ? [{ type: 'builds', id: 'build10' }] : [];
    } else {
      throw new Error(`Unexpected Apple API request: ${url.pathname}`);
    }
    return { status: options.method === 'POST' ? 204 : 200, ok: true, json: async () => ({ data }) };
  };
  await runInNewContext(`(async () => {${source}\n})()`, {
    SignJWT, importPKCS8: async () => ({}), Buffer, URL, URLSearchParams, AbortSignal,
    process: { env: { APP_STORE_CONNECT_API_KEY_BASE64: Buffer.from('fixture-key').toString('base64'), APP_STORE_CONNECT_API_KEY_ID: 'fixture-id', APP_STORE_CONNECT_ISSUER_ID: 'fixture-issuer' } },
    fetch, console: { log() {} }, mkdir: async () => {}, writeFile: async (_path, data) => { saved = JSON.parse(data); },
    setTimeout: () => { throw new Error('Unexpected polling in completed fixture'); },
  });
  return { requests, saved };
}

test('automatic internal groups verify eligibility without a manual assignment', async () => {
  const { requests, saved } = await verify();
  assert.equal(requests.filter(r => r.method === 'POST').length, 0);
  assert.equal(saved.automaticAccess, true);
  assert.equal(saved.internalBuildState, 'IN_BETA_TESTING');
  assert.equal(saved.assigned, false);
});

test('manual groups receive only the exact scoped build assignment', async () => {
  const { requests, saved } = await verify({ automatic: false });
  assert.equal(requests.filter(r => r.method === 'POST').length, 1);
  assert.equal(saved.linked, true);
  assert.equal(saved.assigned, true);
});

test('a different app cannot receive a tester release', async () => {
  await assert.rejects(verify({ wrongApp: true }), /Expected exactly one matching Wanna Join app/);
});

test('export compliance must be resolved before tester assignment', async () => {
  await assert.rejects(verify({ state: 'MISSING_EXPORT_COMPLIANCE', automatic: false }), /blocked for internal testing/);
});
