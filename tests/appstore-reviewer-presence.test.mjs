import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = (await readFile(new URL('../.github/scripts/inspect-appstore-readiness.mjs', import.meta.url), 'utf8')).replace(/^import .*;\n/gm, '');
async function inspect({ productionName = 'wannajoinsupport@gmail.com', betaName = 'wannajoinsupport@gmail.com', productionPassword = 'fixture-private-value', betaPassword = 'fixture-beta-value' } = {}) {
  const requests = [], outputs = [];
  class SignJWT { setProtectedHeader() { return this; } setIssuer() { return this; } setAudience() { return this; } setIssuedAt() { return this; } setExpirationTime() { return this; } async sign() { return 'fixture-token'; } }
  const fetch = async (url, options) => {
    assert.equal(options.method, 'GET');
    assert.equal(options.body, undefined);
    requests.push(url.pathname);
    let data;
    if (url.pathname === '/v1/apps') data = [{ id: '6849314407', attributes: { bundleId: 'app.wannajoin.mobile' } }];
    else if (url.pathname === '/v1/apps/6849314407/appStoreVersions') data = [{ id: 'version', attributes: { versionString: '1.0' } }];
    else if (url.pathname === '/v1/appStoreVersions/version/appStoreReviewDetail') {
      assert.equal(url.searchParams.get('fields[appStoreReviewDetails]'), 'demoAccountName,demoAccountPassword');
      data = { attributes: { demoAccountName: productionName, demoAccountPassword: productionPassword } };
    } else if (url.pathname === '/v1/apps/6849314407/betaAppReviewDetail') {
      assert.equal(url.searchParams.get('fields[betaAppReviewDetails]'), 'demoAccountName,demoAccountPassword');
      data = { attributes: { demoAccountName: betaName, demoAccountPassword: betaPassword } };
    } else throw new Error(`Unexpected request ${url.pathname}`);
    return { ok: true, status: 200, json: async () => ({ data }) };
  };
  await runInNewContext(`(async () => {${source}\n})()`, {
    SignJWT, importPKCS8: async () => ({}), Buffer, URL, URLSearchParams, AbortSignal, fetch,
    process: { env: { REVIEWER_FIELDS_ONLY: 'true', APP_STORE_CONNECT_API_KEY_BASE64: 'Zml4dHVyZQ==', APP_STORE_CONNECT_API_KEY_ID: 'fixture-id', APP_STORE_CONNECT_ISSUER_ID: 'fixture-issuer' } },
    console: { log: value => outputs.push(value) }, mkdir: async () => {}, writeFile: async (_path, value) => outputs.push(value),
  });
  assert.equal(requests.length, 4);
  assert.equal(outputs.length, 2);
  for (const output of outputs) {
    const report = JSON.parse(output);
    assert.ok(Object.values(report).every(value => typeof value === 'boolean'));
    for (const privateValue of [productionName, betaName, productionPassword, betaPassword]) {
      if (privateValue?.trim()) assert.equal(output.includes(privateValue), false, 'Output must not contain private review fields');
    }
  }
  return JSON.parse(outputs[0]);
}

test('reviewer check uses only four GETs and emits exact-match and presence booleans only', async () => {
  assert.deepEqual(await inspect(), { productionUsernameMatchesExpected: true, productionPasswordPresent: true, betaUsernameMatchesExpected: true, betaPasswordPresent: true });
});

test('different usernames and empty passwords cannot appear verified', async () => {
  assert.deepEqual(await inspect({ productionName: 'wrong-production', betaName: 'wrong-beta', productionPassword: '', betaPassword: '  ' }), { productionUsernameMatchesExpected: false, productionPasswordPresent: false, betaUsernameMatchesExpected: false, betaPasswordPresent: false });
});

test('missing stored fields produce false booleans without printing values', async () => {
  assert.deepEqual(await inspect({ productionName: null, betaName: null, productionPassword: null, betaPassword: null }), { productionUsernameMatchesExpected: false, productionPasswordPresent: false, betaUsernameMatchesExpected: false, betaPasswordPresent: false });
});
