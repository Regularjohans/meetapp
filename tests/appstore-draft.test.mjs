import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = (await readFile(new URL('../.github/scripts/prepare-appstore-build15.mjs', import.meta.url), 'utf8')).replace(/^import .*;\n/gm, '');
const targetId = '66852511-2678-4ecd-a286-8f120bc7bdea';
async function run({ mode = 'inspect', state = 'PREPARE_FOR_SUBMISSION', stateAfterBuild, chinaAvailable = false, wrongBuild = false, alreadyPrepared = false } = {}) {
  const requests = [], reports = [];
  const version = { id: 'version', attributes: { versionString: '1.0', platform: 'IOS', appStoreState: state, appVersionState: state, releaseType: alreadyPrepared ? 'AFTER_APPROVAL' : 'MANUAL' } };
  const target = { id: wrongBuild ? 'unexpected-build' : targetId, attributes: { version: '18', processingState: 'VALID', expired: false } };
  let selected = alreadyPrepared ? target : { id: 'old-build17', attributes: { version: '17', processingState: 'VALID' } };
  const territories = ['CHN', 'HKG', 'MAC', 'TWN', 'USA'].map(code => ({ id: code, attributes: { available: code === 'CHN' ? chinaAvailable : true, releaseDate: null, preOrderEnabled: false }, relationships: { territory: { data: { id: code } } } }));
  const before = structuredClone(territories);
  class SignJWT { setProtectedHeader() { return this; } setIssuer() { return this; } setAudience() { return this; } setIssuedAt() { return this; } setExpirationTime() { return this; } async sign() { return 'fixture-token'; } }
  const fetch = async (url, options) => {
    const path = url.pathname, body = options.body ? JSON.parse(options.body) : null;
    requests.push({ method: options.method, path, body });
    let data;
    if (options.method === 'PATCH') {
      if (path === '/v1/territoryAvailabilities/CHN') {
        assert.deepEqual(body.data.attributes, { available: false }); territories[0].attributes.available = false;
      } else if (path === '/v1/appStoreVersions/version/relationships/build') {
        assert.deepEqual(body, { data: { type: 'builds', id: targetId } }); selected = target;
        if (stateAfterBuild) Object.assign(version.attributes, { appStoreState: stateAfterBuild, appVersionState: stateAfterBuild });
      } else if (path === '/v1/appStoreVersions/version') {
        assert.deepEqual(body.data.attributes, { releaseType: 'AFTER_APPROVAL' }); version.attributes.releaseType = 'AFTER_APPROVAL';
      } else throw new Error(`Unexpected mutation ${path}`);
      return { ok: true, status: 204 };
    }
    assert.equal(options.method, 'GET');
    if (path === '/v1/apps') data = [{ id: '6849314407', attributes: { bundleId: 'app.wannajoin.mobile' } }];
    else if (path === '/v1/apps/6849314407/appAvailabilityV2') data = { id: 'availability', attributes: { availableInNewTerritories: true } };
    else if (path === '/v2/appAvailabilities/availability/territoryAvailabilities') data = territories;
    else if (path === '/v1/apps/6849314407/appStoreVersions') data = [version];
    else if (path === '/v1/builds') { assert.equal(url.searchParams.get('filter[version]'), '18'); data = [target]; }
    else if (path === '/v1/appStoreVersions/version/appStoreVersionLocalizations') data = [];
    else if (path === '/v1/appStoreVersions/version/build') data = selected;
    else if (path === '/v1/appStoreVersions/version') data = version;
    else throw new Error(`Unexpected GET ${path}`);
    return { ok: true, status: 200, json: async () => ({ data: structuredClone(data) }) };
  };
  let error;
  try {
    await runInNewContext(`(async () => {${source}\n})()`, {
      SignJWT, importPKCS8: async () => ({}), Buffer, URL, URLSearchParams, AbortSignal, fetch,
      process: { env: { APPSTORE_DRAFT_MODE: mode, APP_STORE_CONNECT_API_KEY_BASE64: 'Zml4dHVyZQ==', APP_STORE_CONNECT_API_KEY_ID: 'fixture-id', APP_STORE_CONNECT_ISSUER_ID: 'fixture-issuer' } },
      console: { log() {} }, mkdir: async () => {}, writeFile: async (path, content) => reports.push({ path, value: JSON.parse(content) }),
    });
  } catch (caught) { error = caught; }
  return { requests, reports, error, territories, before };
}

test('App Store inspect mode makes no changes, even to China availability', async () => {
  const result = await run({ state: 'READY_FOR_REVIEW', chinaAvailable: true });
  assert.ifError(result.error); assert.ok(result.requests.every(request => request.method === 'GET'));
  assert.equal(result.reports[0].value.state, 'READY_FOR_REVIEW');
  assert.equal(result.reports[0].value.selectedBuild.number, '17');
  assert.equal(result.reports[0].value.chinaMainlandExcluded, false);
});
test('preparation selects exact build 18 and automatic release without submitting or changing other territories', async () => {
  const result = await run({ mode: 'prepare', chinaAvailable: true });
  assert.ifError(result.error);
  assert.deepEqual(result.requests.filter(request => request.method === 'PATCH').map(request => request.path), ['/v1/territoryAvailabilities/CHN', '/v1/appStoreVersions/version/relationships/build', '/v1/appStoreVersions/version']);
  assert.deepEqual(result.territories.slice(1), result.before.slice(1));
  const report = result.reports[0].value;
  assert.equal(report.selectedBuild.number, '18'); assert.equal(report.releaseType, 'AFTER_APPROVAL');
  assert.equal(report.otherTerritoriesUnchanged, true); assert.equal(report.submittedForReview, false);
});
test('locked review state or unexpected build stops preparation before any change', async () => {
  for (const options of ['READY_FOR_REVIEW', 'WAITING_FOR_REVIEW', 'IN_REVIEW', 'PENDING_DEVELOPER_RELEASE'].map(state => ({ state, chinaAvailable: true })).concat({ wrongBuild: true })) {
    const result = await run({ mode: 'prepare', ...options });
    assert.ok(result.error); assert.ok(result.requests.every(request => request.method === 'GET'));
  }
});
test('withdrawn version accepts build 18 and automatic release without restarting review', async () => {
  const result = await run({ mode: 'prepare', state: 'DEVELOPER_REJECTED' });
  assert.ifError(result.error);
  assert.deepEqual(result.requests.filter(request => request.method === 'PATCH').map(request => request.path), ['/v1/appStoreVersions/version/relationships/build', '/v1/appStoreVersions/version']);
  assert.equal(result.reports[0].value.state, 'DEVELOPER_REJECTED');
  assert.equal(result.reports[0].value.selectedBuild.number, '18');
  assert.equal(result.reports[0].value.releaseType, 'AFTER_APPROVAL');
  assert.equal(result.reports[0].value.submittedForReview, false);
});
test('already prepared draft is verified without redundant writes', async () => {
  const result = await run({ mode: 'prepare', alreadyPrepared: true });
  assert.ifError(result.error); assert.ok(result.requests.every(request => request.method === 'GET'));
});
test('Apple returning a withdrawn version to draft is allowed, but an active review transition is not', async () => {
  const draft = await run({ mode: 'prepare', state: 'DEVELOPER_REJECTED', stateAfterBuild: 'PREPARE_FOR_SUBMISSION' });
  assert.ifError(draft.error);
  assert.equal(draft.reports[0].value.state, 'PREPARE_FOR_SUBMISSION');
  const activeReview = await run({ mode: 'prepare', state: 'DEVELOPER_REJECTED', stateAfterBuild: 'WAITING_FOR_REVIEW' });
  assert.match(activeReview.error?.message, /could not be verified/);
  assert.equal(activeReview.reports.length, 0);
});
