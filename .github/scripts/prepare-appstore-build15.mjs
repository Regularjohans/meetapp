import { mkdir, writeFile } from 'node:fs/promises';
import { SignJWT, importPKCS8 } from 'jose';

// Legacy filename retained so the existing workflow remains reusable.
const bundleIdentifier = 'app.wannajoin.mobile';
const expectedAppId = '6849314407';
const buildNumber = '18';
const expectedBuildId = '66852511-2678-4ecd-a286-8f120bc7bdea';
const releaseType = 'AFTER_APPROVAL';
const mode = process.env.APPSTORE_DRAFT_MODE || 'inspect';
if (!['inspect', 'prepare'].includes(mode)) throw new Error('Only inspect or prepare is supported; this helper cannot submit review');
const mutations = [], writablePaths = new Set();
const required = name => {
  if (!process.env[name]) throw new Error(`Missing ${name}`);
  return process.env[name];
};
const key = await importPKCS8(Buffer.from(required('APP_STORE_CONNECT_API_KEY_BASE64'), 'base64').toString(), 'ES256');
let token, refreshAt = 0;
async function api(path, body) {
  const url = new URL(path, 'https://api.appstoreconnect.apple.com');
  if (url.origin !== 'https://api.appstoreconnect.apple.com') throw new Error('Unexpected API origin');
  if (body && (mode !== 'prepare' || !writablePaths.has(url.pathname))) throw new Error('Mutation outside scoped draft preparation');
  if (Date.now() >= refreshAt) {
    token = await new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: required('APP_STORE_CONNECT_API_KEY_ID'), typ: 'JWT' })
      .setIssuer(required('APP_STORE_CONNECT_ISSUER_ID')).setAudience('appstoreconnect-v1').setIssuedAt().setExpirationTime('15m').sign(key);
    refreshAt = Date.now() + 10 * 60_000;
  }
  const response = await fetch(url, { method: body ? 'PATCH' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30_000) });
  if (!response.ok) {
    const data = await response.json();
    throw new Error(`Apple API ${response.status}: ${(data.errors || []).map(e => `${e.code}: ${e.title}`).join('; ')}`);
  }
  if (body) mutations.push(url.pathname);
  return response.status === 204 ? {} : response.json();
}
async function all(path) {
  const items = [];
  for (let page = 0; path && page < 100; page++) {
    const data = await api(path); items.push(...data.data); path = data.links?.next;
  }
  if (path) throw new Error('Pagination limit exceeded');
  return items;
}
const apps = await all(`/v1/apps?${new URLSearchParams({ 'filter[bundleId]': bundleIdentifier })}`);
if (apps.length !== 1 || apps[0].id !== expectedAppId || apps[0].attributes.bundleId !== bundleIdentifier) throw new Error('Expected exactly one Wanna Join app');
const appId = apps[0].id;
const availability = (await api(`/v1/apps/${appId}/appAvailabilityV2`)).data;
if (!availability?.id) throw new Error('Existing app availability not found; no availability setup was replaced');
const territoryPath = `/v2/appAvailabilities/${availability.id}/territoryAvailabilities?include=territory&limit=200`;
const before = await all(territoryPath);
const territoryCode = row => row.relationships?.territory?.data?.id;
if (before.some(row => !territoryCode(row)) || new Set(before.map(territoryCode)).size !== before.length) throw new Error('Ambiguous territory snapshot');
const china = before.filter(row => territoryCode(row) === 'CHN');
if (china.length !== 1) throw new Error('Expected exactly one China mainland territory record');
const versions = await all(`/v1/apps/${appId}/appStoreVersions?${new URLSearchParams({ 'filter[platform]': 'IOS', 'filter[versionString]': '1.0' })}`);
if (versions.length !== 1 || versions[0].attributes.versionString !== '1.0' || versions[0].attributes.platform !== 'IOS') throw new Error('Expected exactly one iOS 1.0 version');
const version = versions[0];
const query = new URLSearchParams({ 'filter[app]': appId, 'filter[version]': buildNumber, 'filter[preReleaseVersion.version]': '1.0', 'filter[preReleaseVersion.platform]': 'IOS' });
const builds = await all(`/v1/builds?${query}`);
if (builds.length !== 1 || builds[0].id !== expectedBuildId || builds[0].attributes.version !== buildNumber || builds[0].attributes.expired || builds[0].attributes.processingState !== 'VALID') throw new Error('Expected the verified, valid build 18');
const build = builds[0];
const selectedBefore = (await api(`/v1/appStoreVersions/${version.id}/build`)).data;
const report = { mode, bundleIdentifier, appId, versionId: version.id, version: '1.0',
  state: version.attributes.appStoreState, appVersionState: version.attributes.appVersionState,
  releaseType: version.attributes.releaseType,
  selectedBuild: selectedBefore ? { id: selectedBefore.id, number: selectedBefore.attributes.version, processingState: selectedBefore.attributes.processingState } : null,
  candidateBuild: { id: build.id, number: buildNumber, processingState: build.attributes.processingState },
  chinaMainlandExcluded: china[0].attributes.available === false,
  territoryCount: before.length, availableInNewTerritories: availability.attributes.availableInNewTerritories,
  preservedTerritories: ['HKG', 'MAC', 'TWN'].map(code => ({ code, available: before.find(row => territoryCode(row) === code)?.attributes.available })),
  mutations, submittedForReview: false };
if (mode === 'inspect') {
  report.screenshotSets = [];
  const locales = await all(`/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=200`);
  for (const locale of locales) {
    const sets = await all(`/v1/appStoreVersionLocalizations/${locale.id}/appScreenshotSets?limit=200`);
    for (const set of sets) {
      const images = await all(`/v1/appScreenshotSets/${set.id}/appScreenshots?limit=200`);
      report.screenshotSets.push({ locale: locale.attributes.locale, localeId: locale.id, setId: set.id,
        displayType: set.attributes.screenshotDisplayType, count: images.length,
        images: images.map(image => ({ id: image.id, fileName: image.attributes.fileName,
          width: image.attributes.imageAsset?.width, height: image.attributes.imageAsset?.height,
          state: image.attributes.assetDeliveryState?.state })) });
    }
  }
}
await mkdir('work/appstore-draft18', { recursive: true });

if (mode === 'prepare') {
  const current = (await api(`/v1/appStoreVersions/${version.id}`)).data;
  if (!['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED'].includes(current.attributes.appStoreState) || current.attributes.versionString !== '1.0' || current.attributes.platform !== 'IOS') throw new Error(`Draft is not editable (${current.attributes.appStoreState}); no changes made`);
  writablePaths.add(`/v1/territoryAvailabilities/${china[0].id}`);
  writablePaths.add(`/v1/appStoreVersions/${version.id}/relationships/build`);
  writablePaths.add(`/v1/appStoreVersions/${version.id}`);
  if (china[0].attributes.available !== false) {
    await api(`/v1/territoryAvailabilities/${china[0].id}`, {
      data: { type: 'territoryAvailabilities', id: china[0].id, attributes: { available: false } },
    });
  }
  if (selectedBefore?.id !== build.id) await api(`/v1/appStoreVersions/${version.id}/relationships/build`, { data: { type: 'builds', id: build.id } });
  if (current.attributes.releaseType !== releaseType) await api(`/v1/appStoreVersions/${version.id}`, {
    data: { type: 'appStoreVersions', id: version.id, attributes: { releaseType } },
  });
  const after = await all(territoryPath), afterByCode = new Map(after.map(row => [territoryCode(row), row]));
  if (after.length !== before.length || afterByCode.get('CHN')?.attributes.available !== false) throw new Error('China mainland exclusion could not be verified');
  const settings = row => JSON.stringify(['available', 'releaseDate', 'preOrderEnabled', 'preOrderPublishDate'].map(name => row.attributes[name] ?? null));
  for (const row of before) {
    const code = territoryCode(row);
    if (code !== 'CHN' && (!afterByCode.has(code) || settings(row) !== settings(afterByCode.get(code)))) throw new Error(`Another territory changed unexpectedly: ${code}`);
  }
  const availabilityAfter = (await api(`/v1/apps/${appId}/appAvailabilityV2`)).data;
  if (availabilityAfter.attributes.availableInNewTerritories !== availability.attributes.availableInNewTerritories) throw new Error('Future-territory setting changed unexpectedly');
  const selected = (await api(`/v1/appStoreVersions/${version.id}/build`)).data;
  const verified = (await api(`/v1/appStoreVersions/${version.id}`)).data;
  const expectedState = verified.attributes.appStoreState === current.attributes.appStoreState ||
    (current.attributes.appStoreState === 'DEVELOPER_REJECTED' && verified.attributes.appStoreState === 'PREPARE_FOR_SUBMISSION');
  if (selected?.id !== build.id || selected.attributes.version !== buildNumber || verified.attributes.releaseType !== releaseType || !expectedState) throw new Error('Draft build/automatic-release selection could not be verified');
  Object.assign(report, { state: verified.attributes.appStoreState, appVersionState: verified.attributes.appVersionState,
    releaseType: verified.attributes.releaseType, chinaMainlandExcluded: true, otherTerritoriesUnchanged: true,
    selectedBuild: { id: build.id, number: buildNumber, processingState: selected.attributes.processingState } });
}
report.checkedAt = new Date().toISOString();
await writeFile(`work/appstore-draft18/${mode}.json`, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
