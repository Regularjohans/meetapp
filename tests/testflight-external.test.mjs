import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = (await readFile(new URL('../.github/scripts/prepare-external-testflight-build15.mjs', import.meta.url), 'utf8')).replace(/^import .*;\n/gm, '');
const appId = '6849314407', buildId = '66852511-2678-4ecd-a286-8f120bc7bdea', groupId = '403924e4-b935-446f-9060-77fbc678114a';
async function run({ mode = 'inspect', alreadyAssigned = false, releaseType = 'AFTER_APPROVAL', wrongGroup = false, chinaAvailable = false, reviewExists = false, changeLimit = false, changeTerritory = false } = {}) {
  const requests = [], reports = [];
  const groups = [
    { id: 'internal', attributes: { name: 'Internal Testers', isInternalGroup: true, hasAccessToAllBuilds: true } },
    { id: wrongGroup ? 'unrelated' : groupId, attributes: { name: 'Wanna Join? Beta', isInternalGroup: false, publicLinkEnabled: true, publicLinkLimitEnabled: true, publicLinkLimit: 50, publicLink: 'https://testflight.apple.com/join/fixture' } },
  ];
  const builds = new Map([['internal', [{ id: buildId }]], [groups[1].id, [{ id: 'old-build15' }, { id: 'old-build17' }, ...(alreadyAssigned ? [{ id: buildId }] : [])]]]);
  const territories = ['CHN', 'HKG', 'MAC', 'TWN', 'USA'].map(id => ({ id, attributes: { available: id === 'CHN' ? chinaAvailable : true }, relationships: { territory: { data: { id } } } }));
  const version = { id: 'version', attributes: { versionString: '1.0', appStoreState: 'PREPARE_FOR_SUBMISSION', releaseType } };
  class SignJWT { setProtectedHeader() { return this; } setIssuer() { return this; } setAudience() { return this; } setIssuedAt() { return this; } setExpirationTime() { return this; } async sign() { return 'fixture-token'; } }
  const fetch = async (url, options) => {
    const path = url.pathname, body = options.body ? JSON.parse(options.body) : null;
    requests.push({ method: options.method, path, body });
    assert.doesNotMatch(path, /betaTesters|ReviewDetail/, 'Assignment must not access testers or private reviewer records');
    if (options.method !== 'GET') {
      assert.equal(options.method, 'POST');
      assert.equal(path, `/v1/betaGroups/${groupId}/relationships/builds`);
      assert.deepEqual(body, { data: [{ type: 'builds', id: buildId }] });
      builds.get(groupId).push({ id: buildId });
      if (changeLimit) groups[1].attributes.publicLinkLimit = 25;
      if (changeTerritory) territories[1].attributes.available = false;
      return { ok: true, status: 204 };
    }
    let data;
    if (path === `/v1/apps/${appId}`) data = { id: appId, attributes: { name: 'Wanna Join?', bundleId: 'app.wannajoin.mobile', primaryLocale: 'en-US' } };
    else if (path === `/v1/builds/${buildId}`) data = { id: buildId, attributes: { version: '18', processingState: 'VALID', expired: false, buildAudienceType: 'APP_STORE_ELIGIBLE' }, relationships: { app: { data: { id: appId } } } };
    else if (path === `/v1/builds/${buildId}/buildBetaDetail`) data = { id: 'beta-detail', attributes: { externalBuildState: 'READY_FOR_BETA_SUBMISSION', internalBuildState: 'IN_BETA_TESTING' } };
    else if (path === `/v1/apps/${appId}/betaGroups`) data = groups;
    else if (/^\/v1\/betaGroups\/[^/]+\/relationships\/builds$/.test(path)) data = builds.get(path.split('/')[3]);
    else if (path.endsWith('/relationships/betaRecruitmentCriteria')) data = null;
    else if (path === `/v1/apps/${appId}/betaAppLocalizations`) data = [{ id: 'public-locale', attributes: { locale: 'en-US', description: 'Existing description' } }];
    else if (path === `/v1/builds/${buildId}/betaBuildLocalizations`) data = [];
    else if (path === `/v1/builds/${buildId}/betaAppReviewSubmission`) data = reviewExists ? { id: 'existing-review' } : null;
    else if (path === `/v1/apps/${appId}/appStoreVersions`) data = [version];
    else if (path === '/v1/appStoreVersions/version') data = version;
    else if (path === '/v1/appStoreVersions/version/relationships/build') data = { id: buildId };
    else if (path === `/v1/apps/${appId}/appAvailabilityV2`) data = { id: 'availability', attributes: { availableInNewTerritories: true } };
    else if (path === '/v2/appAvailabilities/availability/territoryAvailabilities') data = territories;
    else throw new Error(`Unexpected API request ${path}`);
    return { ok: true, status: 200, json: async () => ({ data: structuredClone(data) }) };
  };
  let error;
  try {
    await runInNewContext(`(async () => {${source}\n})()`, {
      SignJWT, importPKCS8: async () => ({}), Buffer, URL, URLSearchParams, AbortSignal, structuredClone, fetch,
      process: { env: { EXTERNAL_TESTFLIGHT_MODE: mode, APP_STORE_CONNECT_API_KEY_BASE64: 'Zml4dHVyZQ==', APP_STORE_CONNECT_API_KEY_ID: 'fixture-id', APP_STORE_CONNECT_ISSUER_ID: 'fixture-issuer' } },
      console: { log() {} }, mkdir: async () => {}, writeFile: async (path, value) => reports.push({ path, value: JSON.parse(value) }),
    });
  } catch (caught) { error = caught; }
  return { requests, reports, error };
}

test('external inspection is GET-only and never accesses reviewer credentials or tester identities', async () => {
  const result = await run();
  assert.ifError(result.error);
  assert.ok(result.requests.every(row => row.method === 'GET'));
  assert.equal(result.reports[0].value.externalInvitation.selectedBuildAssigned, false);
});

test('preparation only adds build18 and preserves existing group settings, builds and production', async () => {
  const result = await run({ mode: 'prepare' });
  assert.ifError(result.error);
  assert.equal(result.requests.filter(row => row.method !== 'GET').length, 1);
  const report = result.reports[0].value;
  assert.equal(report.externalInvitation.selectedBuildAssigned, true);
  assert.equal(report.externalInvitation.publicLinkLimit, 50);
  assert.equal(report.externalInvitation.usableForTesting, false);
  assert.equal(report.productionDraftAndTerritoriesUnchanged, true);
  assert.equal(report.groupSettingsAndOtherBuildsUnchanged, true);
  assert.equal(report.metadataModified, false);
  assert.equal(report.betaReviewSubmitted, false);
  assert.deepEqual(report.groups.find(row => row.id === groupId).buildIds, [buildId, 'old-build15', 'old-build17']);
});

test('an existing build18 assignment is verified without redundant mutation', async () => {
  const result = await run({ mode: 'prepare', alreadyAssigned: true });
  assert.ifError(result.error);
  assert.ok(result.requests.every(row => row.method === 'GET'));
});

test('unexpected baselines stop before changing any Apple resource', async () => {
  for (const options of [{ releaseType: 'MANUAL' }, { wrongGroup: true }, { chinaAvailable: true }, { reviewExists: true }]) {
    const result = await run({ mode: 'prepare', ...options });
    assert.ok(result.error);
    assert.ok(result.requests.every(row => row.method === 'GET'));
  }
});

test('unexpected link-limit or territory changes fail final verification', async () => {
  for (const options of [{ changeLimit: true }, { changeTerritory: true }]) {
    const result = await run({ mode: 'prepare', ...options });
    assert.match(result.error?.message, /changed unexpectedly/);
    assert.equal(result.reports.length, 0);
  }
});
