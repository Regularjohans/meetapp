import { mkdir, writeFile } from 'node:fs/promises';
import { SignJWT, importPKCS8 } from 'jose';

const appId = '6849314407';
const bundleId = 'app.wannajoin.mobile';
const buildId = '66852511-2678-4ecd-a286-8f120bc7bdea';
const externalGroupId = '403924e4-b935-446f-9060-77fbc678114a';
const mode = process.env.EXTERNAL_TESTFLIGHT_MODE || 'inspect';
if (!['inspect', 'prepare'].includes(mode)) throw new Error('Only inspect or prepare is supported; review submission is intentionally unavailable');
const externalGroupName = 'Wanna Join? Beta';
const mutations = [];
const writableResources = new Set();
const required = name => { if (!process.env[name]) throw new Error(`Missing ${name}`); return process.env[name]; };
const key = await importPKCS8(Buffer.from(required('APP_STORE_CONNECT_API_KEY_BASE64'), 'base64').toString(), 'ES256');
const token = await new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: required('APP_STORE_CONNECT_API_KEY_ID'), typ: 'JWT' })
  .setIssuer(required('APP_STORE_CONNECT_ISSUER_ID')).setAudience('appstoreconnect-v1').setIssuedAt().setExpirationTime('15m').sign(key);
async function api(path, { allowMissing = false, method = 'GET', body } = {}) {
  const url = new URL(path, 'https://api.appstoreconnect.apple.com');
  if (url.origin !== 'https://api.appstoreconnect.apple.com') throw new Error('Unexpected Apple API origin');
  if (method !== 'GET' && (mode !== 'prepare' || method !== 'POST' || !writableResources.has(`${method} ${url.pathname}`))) throw new Error('Mutation outside the scoped external build assignment');
  const response = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30_000) });
  if (allowMissing && response.status === 404) return { data: null };
  const data = response.status === 204 ? { data: null } : await response.json();
  if (!response.ok) {
    const error = new Error(`Apple API ${response.status}: ${(data.errors || []).map(e => `${e.code}: ${e.title}${method !== 'GET' ? ` (${e.source?.pointer || url.pathname}): ${e.detail || ''}` : ''}`).join('; ')}`);
    error.status = response.status;
    throw error;
  }
  if (method !== 'GET') mutations.push({ method, path: url.pathname });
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
const app = (await api(`/v1/apps/${appId}?${fields('apps', 'name,bundleId,primaryLocale')}`)).data;
if (app.attributes.bundleId !== bundleId) throw new Error('Unexpected app identity');
const build = (await api(`/v1/builds/${buildId}?include=app,preReleaseVersion&${fields('builds', 'version,processingState,expired,usesNonExemptEncryption,buildAudienceType,app,preReleaseVersion')}`)).data;
if (build.attributes.version !== '18' || build.relationships.app.data.id !== appId || build.attributes.expired || build.attributes.processingState !== 'VALID') throw new Error('Build 18 identity or eligibility changed');
async function readGroups() {
  const groups = await all(`/v1/apps/${appId}/betaGroups?limit=200`);
  const summaries = [];
  for (const group of groups) {
    const builds = await all(`/v1/betaGroups/${group.id}/relationships/builds?limit=200`);
    const criteria = group.attributes.isInternalGroup ? null : (await api(`/v1/betaGroups/${group.id}/relationships/betaRecruitmentCriteria`)).data;
    summaries.push({ id: group.id, ...group.attributes, hasRecruitmentCriteria: Boolean(criteria && (!Array.isArray(criteria) || criteria.length)),
      selectedBuildAssigned: builds.some(row => row.id === buildId), buildIds: builds.map(row => row.id).sort() });
  }
  return summaries;
}
let betaDetail = (await api(`/v1/builds/${buildId}/buildBetaDetail`)).data;
let groupSummaries = await readGroups();
let betaLocales = await all(`/v1/apps/${appId}/betaAppLocalizations?limit=200`);
let buildLocales = await all(`/v1/builds/${buildId}/betaBuildLocalizations?limit=200`);
const betaSubmission = (await api(`/v1/builds/${buildId}/betaAppReviewSubmission`, { allowMissing: true })).data;
const versions = await all(`/v1/apps/${appId}/appStoreVersions?${new URLSearchParams({ 'filter[versionString]': '1.0', 'filter[platform]': 'IOS' })}`);
if (versions.length !== 1) throw new Error('Expected one existing iOS 1.0 draft');
const version = versions[0];
const selected = (await api(`/v1/appStoreVersions/${version.id}/relationships/build`)).data;
const availability = (await api(`/v1/apps/${appId}/appAvailabilityV2`)).data;
const territories = await all(`/v2/appAvailabilities/${availability.id}/territoryAvailabilities?include=territory&limit=200`);
const productionSnapshot = async () => {
  const currentVersion = (await api(`/v1/appStoreVersions/${version.id}?${fields('appStoreVersions', 'versionString,appStoreState,releaseType')}`)).data;
  const currentSelected = (await api(`/v1/appStoreVersions/${version.id}/relationships/build`)).data;
  const currentAvailability = (await api(`/v1/apps/${appId}/appAvailabilityV2`)).data;
  const currentTerritories = await all(`/v2/appAvailabilities/${currentAvailability.id}/territoryAvailabilities?include=territory&limit=200`);
  return { version: currentVersion.attributes, selectedBuild: currentSelected?.id,
    futureTerritories: currentAvailability.attributes.availableInNewTerritories,
    territories: currentTerritories.map(row => ({ id: row.relationships.territory.data.id, attributes: row.attributes })).sort((a, b) => a.id.localeCompare(b.id)) };
};
let externalGroup = groupSummaries.find(row => row.id === externalGroupId) || null;
if (mode === 'prepare') {
  if (build.attributes.buildAudienceType !== 'APP_STORE_ELIGIBLE') throw new Error('Build is not eligible for external testing');
  if (version.attributes.releaseType !== 'AFTER_APPROVAL' || version.attributes.appStoreState !== 'PREPARE_FOR_SUBMISSION' || selected?.id !== buildId) throw new Error('Production draft baseline changed');
  if (territories.find(row => row.relationships?.territory?.data?.id === 'CHN')?.attributes.available !== false) throw new Error('Mainland China exclusion baseline changed');
  if (betaSubmission) throw new Error('A beta review already exists; inspect before preparing again');
  if (!externalGroup || externalGroup.isInternalGroup || externalGroup.name !== externalGroupName || groupSummaries.filter(row => !row.isInternalGroup && row.name === externalGroupName).length !== 1) throw new Error('Expected the existing external group; no group will be created');
  const productionBefore = JSON.stringify(await productionSnapshot());
  const expectedGroups = structuredClone(groupSummaries);
  const expectedGroup = expectedGroups.find(row => row.id === externalGroupId);
  expectedGroup.buildIds = [...new Set([...expectedGroup.buildIds, buildId])].sort();
  expectedGroup.selectedBuildAssigned = true;
  const snapshotGroups = groups => JSON.stringify(groups.map(group => Object.fromEntries(Object.entries(group).sort(([a], [b]) => a.localeCompare(b)))).sort((a, b) => a.id.localeCompare(b.id)));
  const assignmentPath = `/v1/betaGroups/${externalGroupId}/relationships/builds`;
  writableResources.add(`POST ${assignmentPath}`);
  if (!externalGroup.selectedBuildAssigned) await api(assignmentPath, { method: 'POST', body: { data: [{ type: 'builds', id: buildId }] } });
  groupSummaries = await readGroups();
  externalGroup = groupSummaries.find(row => row.id === externalGroupId);
  if (snapshotGroups(groupSummaries) !== snapshotGroups(expectedGroups)) throw new Error('Group settings or another build assignment changed unexpectedly');
  if (productionBefore !== JSON.stringify(await productionSnapshot())) throw new Error('Production draft or territory settings changed unexpectedly');
  betaDetail = (await api(`/v1/builds/${buildId}/buildBetaDetail`)).data;
  if ((await api(`/v1/builds/${buildId}/betaAppReviewSubmission`, { allowMissing: true })).data) throw new Error('Unexpected beta review submission appeared');
}
const report = {
  mode, checkedAt: new Date().toISOString(), app: { id: appId, bundleId, name: app.attributes.name, primaryLocale: app.attributes.primaryLocale },
  build: { id: buildId, ...build.attributes, betaDetailId: betaDetail.id, ...betaDetail.attributes }, groups: groupSummaries,
  betaLocales: betaLocales.map(row => ({ id: row.id, ...row.attributes })),
  buildLocales: buildLocales.map(row => ({ id: row.id, ...row.attributes })),
  betaSubmission: betaSubmission ? { id: betaSubmission.id, ...betaSubmission.attributes } : null,
  productionDraft: { id: version.id, version: version.attributes.versionString, state: version.attributes.appStoreState, releaseType: version.attributes.releaseType, selectedBuildId: selected?.id },
  availability: { chinaMainlandExcluded: territories.find(row => row.relationships?.territory?.data?.id === 'CHN')?.attributes.available === false, territoryCount: territories.length, availableInNewTerritories: availability.attributes.availableInNewTerritories },
  externalInvitation: externalGroup ? { groupId: externalGroup.id, name: externalGroup.name, publicLink: externalGroup.publicLink,
    publicLinkEnabled: externalGroup.publicLinkEnabled, publicLinkLimit: externalGroup.publicLinkLimit, publicLinkLimitEnabled: externalGroup.publicLinkLimitEnabled,
    selectedBuildAssigned: externalGroup.selectedBuildAssigned, hasRecruitmentCriteria: externalGroup.hasRecruitmentCriteria,
    usableForTesting: externalGroup.publicLinkEnabled === true && externalGroup.selectedBuildAssigned && betaDetail.attributes.externalBuildState === 'IN_BETA_TESTING' } : null,
  credentialsRequestedOrRead: false, mutationsPerformed: mutations.length > 0, mutations,
  credentialFieldsModified: false, metadataModified: false, testerMembershipModified: false,
  productionDraftAndTerritoriesUnchanged: mode === 'prepare' ? true : null,
  internalTesterGroupUnchanged: mode === 'prepare' ? true : null,
  groupSettingsAndOtherBuildsUnchanged: mode === 'prepare' ? true : null,
  reviewerAccessVerified: false, betaReviewSubmitted: false,
  remainingReviewBlocker: 'A working dedicated Google or Apple reviewer account must replace the obsolete app email/password review route in the designated demo account fields. App Google sign-in was verified separately; fresh password access and private store-review fields remain pending. This helper does not verify credentials or submit review.',
};
await mkdir('work/external-testflight-build18', { recursive: true });
await writeFile(`work/external-testflight-build18/${mode}.json`, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
