import { mkdir, writeFile } from 'node:fs/promises';
import { SignJWT, importPKCS8 } from 'jose';

const appId = '6849314407';
const bundleId = 'app.wannajoin.mobile';
const buildId = '267e2d0d-1573-4619-b0e7-773dc507e2b8';
const mode = process.env.EXTERNAL_TESTFLIGHT_MODE || 'inspect';
if (mode !== 'inspect') throw new Error('Only read-only inspection is enabled until existing setup is reviewed');
const required = name => { if (!process.env[name]) throw new Error(`Missing ${name}`); return process.env[name]; };
const key = await importPKCS8(Buffer.from(required('APP_STORE_CONNECT_API_KEY_BASE64'), 'base64').toString(), 'ES256');
const token = await new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: required('APP_STORE_CONNECT_API_KEY_ID'), typ: 'JWT' })
  .setIssuer(required('APP_STORE_CONNECT_ISSUER_ID')).setAudience('appstoreconnect-v1').setIssuedAt().setExpirationTime('15m').sign(key);
async function api(path, { allowMissing = false } = {}) {
  const url = new URL(path, 'https://api.appstoreconnect.apple.com');
  if (url.origin !== 'https://api.appstoreconnect.apple.com') throw new Error('Unexpected Apple API origin');
  const response = await fetch(url, { method: 'GET', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000) });
  if (allowMissing && response.status === 404) return { data: null };
  const data = await response.json();
  if (!response.ok) throw new Error(`Apple API ${response.status}: ${(data.errors || []).map(e => `${e.code}: ${e.title}`).join('; ')}`);
  return data;
}
async function all(path) {
  const rows = [];
  for (let page = 0; path && page < 100; page++) {
    const response = await api(path); rows.push(...response.data); path = response.links?.next;
  }
  if (path) throw new Error('Pagination limit exceeded');
  return rows;
}
const fields = (type, names) => new URLSearchParams({ [`fields[${type}]`]: names }).toString();
const contactFields = 'contactFirstName,contactLastName,contactPhone,contactEmail,demoAccountRequired';
const contactSummary = item => item ? { id: item.id, demoAccountRequired: item.attributes.demoAccountRequired,
  contactFieldsPresent: Object.fromEntries(['contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail'].map(name => [name, Boolean(item.attributes[name])])) } : null;
const app = (await api(`/v1/apps/${appId}?${fields('apps', 'name,bundleId,primaryLocale')}`)).data;
if (app.attributes.bundleId !== bundleId) throw new Error('Unexpected app identity');
const build = (await api(`/v1/builds/${buildId}?include=app,preReleaseVersion&${fields('builds', 'version,processingState,expired,usesNonExemptEncryption,buildAudienceType,app,preReleaseVersion')}`)).data;
if (build.attributes.version !== '15' || build.relationships.app.data.id !== appId || build.attributes.expired || build.attributes.processingState !== 'VALID') throw new Error('Build 15 identity or eligibility changed');
const betaDetail = (await api(`/v1/builds/${buildId}/buildBetaDetail`)).data;
const groups = await all(`/v1/apps/${appId}/betaGroups?limit=200`);
const groupSummaries = [];
for (const group of groups) {
  const builds = await all(`/v1/betaGroups/${group.id}/relationships/builds?limit=200`);
  groupSummaries.push({ id: group.id, ...group.attributes, selectedBuildAssigned: builds.some(row => row.id === buildId), buildIds: builds.map(row => row.id) });
}
const betaReview = (await api(`/v1/apps/${appId}/betaAppReviewDetail?${fields('betaAppReviewDetails', contactFields)}`, { allowMissing: true })).data;
const betaLocales = await all(`/v1/apps/${appId}/betaAppLocalizations?limit=200`);
const buildLocales = await all(`/v1/builds/${buildId}/betaBuildLocalizations?limit=200`);
const betaSubmission = (await api(`/v1/builds/${buildId}/betaAppReviewSubmission`, { allowMissing: true })).data;
const versions = await all(`/v1/apps/${appId}/appStoreVersions?${new URLSearchParams({ 'filter[versionString]': '1.0', 'filter[platform]': 'IOS' })}`);
if (versions.length !== 1) throw new Error('Expected one existing iOS 1.0 draft');
const version = versions[0];
const selected = (await api(`/v1/appStoreVersions/${version.id}/relationships/build`)).data;
const productionContact = (await api(`/v1/appStoreVersions/${version.id}/appStoreReviewDetail?${fields('appStoreReviewDetails', contactFields)}`, { allowMissing: true })).data;
const availability = (await api(`/v1/apps/${appId}/appAvailabilityV2`)).data;
const territories = await all(`/v2/appAvailabilities/${availability.id}/territoryAvailabilities?include=territory&limit=200`);
const report = {
  mode, checkedAt: new Date().toISOString(), app: { id: appId, bundleId, name: app.attributes.name, primaryLocale: app.attributes.primaryLocale },
  build: { id: buildId, ...build.attributes, betaDetailId: betaDetail.id, ...betaDetail.attributes }, groups: groupSummaries,
  betaReview: contactSummary(betaReview), productionReviewContact: contactSummary(productionContact),
  betaLocales: betaLocales.map(row => ({ id: row.id, ...row.attributes })),
  buildLocales: buildLocales.map(row => ({ id: row.id, ...row.attributes })),
  betaSubmission: betaSubmission ? { id: betaSubmission.id, ...betaSubmission.attributes } : null,
  productionDraft: { id: version.id, version: version.attributes.versionString, state: version.attributes.appStoreState, releaseType: version.attributes.releaseType, selectedBuildId: selected?.id },
  availability: { chinaMainlandExcluded: territories.find(row => row.relationships?.territory?.data?.id === 'CHN')?.attributes.available === false, territoryCount: territories.length, availableInNewTerritories: availability.attributes.availableInNewTerritories },
  credentialsRequestedOrRead: false, mutationsPerformed: false,
  reviewerAccessVerified: false,
};
await mkdir('work/external-testflight-build15', { recursive: true });
await writeFile(`work/external-testflight-build15/${mode}.json`, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
