import { mkdir, writeFile } from 'node:fs/promises';
import { SignJWT, importPKCS8 } from 'jose';

const bundleIdentifier = 'app.wannajoin.mobile';
const required = name => {
  if (!process.env[name]) throw new Error(`Missing ${name}`);
  return process.env[name];
};
const key = await importPKCS8(Buffer.from(required('APP_STORE_CONNECT_API_KEY_BASE64'), 'base64').toString(), 'ES256');
let token, refreshAt = 0;
async function api(path, body) {
  const url = new URL(path, 'https://api.appstoreconnect.apple.com');
  if (url.origin !== 'https://api.appstoreconnect.apple.com') throw new Error('Unexpected API origin');
  if (Date.now() >= refreshAt) {
    token = await new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: required('APP_STORE_CONNECT_API_KEY_ID'), typ: 'JWT' })
      .setIssuer(required('APP_STORE_CONNECT_ISSUER_ID')).setAudience('appstoreconnect-v1').setIssuedAt().setExpirationTime('15m').sign(key);
    refreshAt = Date.now() + 10 * 60_000;
  }
  const response = await fetch(url, { method: body ? 'PATCH' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30_000) });
  if (response.status === 204) return {};
  const data = await response.json();
  if (!response.ok) throw new Error(`Apple API ${response.status}: ${(data.errors || []).map(e => `${e.code}: ${e.title}`).join('; ')}`);
  return data;
}
async function all(path) {
  const items = [];
  for (let page = 0; path && page < 100; page++) {
    const data = await api(path);
    items.push(...data.data);
    path = data.links?.next;
  }
  if (path) throw new Error('Pagination limit exceeded');
  return items;
}
const apps = await all(`/v1/apps?${new URLSearchParams({ 'filter[bundleId]': bundleIdentifier })}`);
if (apps.length !== 1 || apps[0].attributes.bundleId !== bundleIdentifier) throw new Error('Expected exactly one Wanna Join app');
const appId = apps[0].id;
const availability = (await api(`/v1/apps/${appId}/appAvailabilityV2`)).data;
if (!availability?.id) throw new Error('Existing app availability not found; no availability setup was replaced');
const territoryPath = `/v2/appAvailabilities/${availability.id}/territoryAvailabilities?include=territory&limit=200`;
const before = await all(territoryPath);
const territoryCode = row => row.relationships?.territory?.data?.id;
if (before.some(row => !territoryCode(row)) || new Set(before.map(territoryCode)).size !== before.length) throw new Error('Ambiguous territory snapshot');
const china = before.filter(row => territoryCode(row) === 'CHN');
if (china.length !== 1) throw new Error('Expected exactly one China mainland territory record');
if (china[0].attributes.available !== false) {
  await api(`/v1/territoryAvailabilities/${china[0].id}`, {
    data: { type: 'territoryAvailabilities', id: china[0].id, attributes: { available: false } },
  });
}
const after = await all(territoryPath);
const afterByCode = new Map(after.map(row => [territoryCode(row), row]));
if (after.length !== before.length || afterByCode.get('CHN')?.attributes.available !== false) throw new Error('China mainland exclusion could not be verified');
const settings = row => JSON.stringify(['available', 'releaseDate', 'preOrderEnabled', 'preOrderPublishDate'].map(name => row.attributes[name] ?? null));
for (const row of before) {
  const code = territoryCode(row);
  if (code !== 'CHN' && (!afterByCode.has(code) || settings(row) !== settings(afterByCode.get(code)))) throw new Error(`Another territory changed unexpectedly: ${code}`);
}
const availabilityAfter = (await api(`/v1/apps/${appId}/appAvailabilityV2`)).data;
if (availabilityAfter.attributes.availableInNewTerritories !== availability.attributes.availableInNewTerritories) throw new Error('Future-territory setting changed unexpectedly');
const report = { bundleIdentifier, appId, chinaMainlandExcluded: true, chinaPreviouslyAvailable: china[0].attributes.available,
  otherTerritoriesUnchanged: true, territoryCount: before.length,
  availableInNewTerritories: availabilityAfter.attributes.availableInNewTerritories,
  preservedTerritories: ['HKG', 'MAC', 'TWN'].map(code => ({ code, available: afterByCode.get(code)?.attributes.available })),
  selectedBuild: null };
await mkdir('work/appstore-draft17', { recursive: true });
await writeFile('work/appstore-draft17/availability.json', JSON.stringify(report, null, 2) + '\n');
console.log('Verified China mainland excluded; all other territories and future-territory preference unchanged.');

const versions = await all(`/v1/apps/${appId}/appStoreVersions?${new URLSearchParams({ 'filter[platform]': 'IOS', 'filter[versionString]': '1.0' })}`);
if (versions.length !== 1 || versions[0].attributes.versionString !== '1.0' || versions[0].attributes.platform !== 'IOS') throw new Error('Expected exactly one iOS 1.0 version');
const version = versions[0];
if (version.attributes.appStoreState !== 'PREPARE_FOR_SUBMISSION' || version.attributes.releaseType !== 'MANUAL') throw new Error('Draft state or manual release preference changed; build selection stopped');
const query = new URLSearchParams({ 'filter[app]': appId, 'filter[version]': '17', 'filter[preReleaseVersion.version]': '1.0', 'filter[preReleaseVersion.platform]': 'IOS' });
let build;
const deadline = Date.now() + 40 * 60_000;
while (Date.now() < deadline) {
  const builds = await all(`/v1/builds?${query}`);
  if (builds.length > 1) throw new Error('Ambiguous build 17');
  build = builds[0];
  if (build?.attributes.expired || ['INVALID', 'FAILED'].includes(build?.attributes.processingState)) throw new Error('Build 17 is not eligible');
  if (build?.attributes.processingState === 'VALID') break;
  await new Promise(resolve => setTimeout(resolve, 30_000));
}
if (build?.attributes.processingState !== 'VALID' || build.attributes.version !== '17') throw new Error('Build 17 processing did not complete in time');
const current = (await api(`/v1/appStoreVersions/${version.id}`)).data;
if (current.attributes.appStoreState !== 'PREPARE_FOR_SUBMISSION' || current.attributes.releaseType !== 'MANUAL') throw new Error('Draft changed before build selection; stopped');
const previous = (await api(`/v1/appStoreVersions/${version.id}/relationships/build`)).data;
if (previous?.id !== build.id) {
  await api(`/v1/appStoreVersions/${version.id}/relationships/build`, { data: { type: 'builds', id: build.id } });
}
const selected = (await api(`/v1/appStoreVersions/${version.id}/build`)).data;
const verifiedVersion = (await api(`/v1/appStoreVersions/${version.id}`)).data;
if (selected?.id !== build.id || selected.attributes.version !== '17' || verifiedVersion.attributes.releaseType !== 'MANUAL' || verifiedVersion.attributes.appStoreState !== 'PREPARE_FOR_SUBMISSION') throw new Error('Draft build selection could not be verified');
report.selectedBuild = { id: build.id, number: '17', processingState: selected.attributes.processingState, versionId: version.id, version: '1.0', releaseType: verifiedVersion.attributes.releaseType, state: verifiedVersion.attributes.appStoreState };
report.checkedAt = new Date().toISOString();
await writeFile('work/appstore-draft17/draft.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
