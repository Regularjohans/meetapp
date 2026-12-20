import { mkdir, writeFile } from 'node:fs/promises';
import { SignJWT, importPKCS8 } from 'jose';

const appId = '6849314407';
const bundleId = 'app.wannajoin.mobile';
const buildId = '267e2d0d-1573-4619-b0e7-773dc507e2b8';
const mode = process.env.EXTERNAL_TESTFLIGHT_MODE || 'inspect';
if (!['inspect', 'prepare'].includes(mode)) throw new Error('Only inspect or prepare is supported; review submission is intentionally unavailable');
const externalGroupName = 'Wanna Join? Beta';
const mutations = [];
const preparationHolds = [];
const writableResources = new Set();
const required = name => { if (!process.env[name]) throw new Error(`Missing ${name}`); return process.env[name]; };
const key = await importPKCS8(Buffer.from(required('APP_STORE_CONNECT_API_KEY_BASE64'), 'base64').toString(), 'ES256');
const token = await new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: required('APP_STORE_CONNECT_API_KEY_ID'), typ: 'JWT' })
  .setIssuer(required('APP_STORE_CONNECT_ISSUER_ID')).setAudience('appstoreconnect-v1').setIssuedAt().setExpirationTime('15m').sign(key);
async function api(path, { allowMissing = false, method = 'GET', body } = {}) {
  const url = new URL(path, 'https://api.appstoreconnect.apple.com');
  if (url.origin !== 'https://api.appstoreconnect.apple.com') throw new Error('Unexpected Apple API origin');
  if (method !== 'GET') {
    if (mode !== 'prepare' || !['POST', 'PATCH'].includes(method) || !writableResources.has(`${method} ${url.pathname}`)) throw new Error('Mutation outside the scoped external beta preparation');
  }
  const response = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30_000) });
  if (allowMissing && response.status === 404) return { data: null };
  const data = response.status === 204 ? { data: null } : await response.json();
  if (!response.ok) {
    const error = new Error(`Apple API ${response.status}: ${(data.errors || []).map(e => `${e.code}: ${e.title}`).join('; ')}`);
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
const contactFields = 'contactFirstName,contactLastName,contactPhone,contactEmail,demoAccountRequired';
const contactSummary = item => item ? { id: item.id, demoAccountRequired: item.attributes.demoAccountRequired,
  contactFieldsPresent: Object.fromEntries(['contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail'].map(name => [name, Boolean(item.attributes[name])])) } : null;
const app = (await api(`/v1/apps/${appId}?${fields('apps', 'name,bundleId,primaryLocale')}`)).data;
if (app.attributes.bundleId !== bundleId) throw new Error('Unexpected app identity');
const build = (await api(`/v1/builds/${buildId}?include=app,preReleaseVersion&${fields('builds', 'version,processingState,expired,usesNonExemptEncryption,buildAudienceType,app,preReleaseVersion')}`)).data;
if (build.attributes.version !== '15' || build.relationships.app.data.id !== appId || build.attributes.expired || build.attributes.processingState !== 'VALID') throw new Error('Build 15 identity or eligibility changed');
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
const betaReview = (await api(`/v1/apps/${appId}/betaAppReviewDetail?${fields('betaAppReviewDetails', contactFields)}`, { allowMissing: true })).data;
let betaLocales = await all(`/v1/apps/${appId}/betaAppLocalizations?limit=200`);
let buildLocales = await all(`/v1/builds/${buildId}/betaBuildLocalizations?limit=200`);
const betaSubmission = (await api(`/v1/builds/${buildId}/betaAppReviewSubmission`, { allowMissing: true })).data;
const versions = await all(`/v1/apps/${appId}/appStoreVersions?${new URLSearchParams({ 'filter[versionString]': '1.0', 'filter[platform]': 'IOS' })}`);
if (versions.length !== 1) throw new Error('Expected one existing iOS 1.0 draft');
const version = versions[0];
const selected = (await api(`/v1/appStoreVersions/${version.id}/relationships/build`)).data;
const productionContact = (await api(`/v1/appStoreVersions/${version.id}/appStoreReviewDetail?${fields('appStoreReviewDetails', contactFields)}`, { allowMissing: true })).data;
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
let externalGroup = groupSummaries.find(row => !row.isInternalGroup && row.name === externalGroupName) || null;
if (mode === 'prepare') {
  if (build.attributes.buildAudienceType !== 'APP_STORE_ELIGIBLE') throw new Error('Build is not eligible for external testing');
  if (version.attributes.releaseType !== 'MANUAL' || version.attributes.appStoreState !== 'PREPARE_FOR_SUBMISSION' || selected?.id !== buildId) throw new Error('Production draft baseline changed');
  if (territories.find(row => row.relationships?.territory?.data?.id === 'CHN')?.attributes.available !== false) throw new Error('Mainland China exclusion baseline changed');
  if (betaSubmission) throw new Error('A beta review already exists; inspect before preparing again');
  if (groupSummaries.filter(row => !row.isInternalGroup && row.name === externalGroupName).length > 1) throw new Error('Ambiguous external group');
  if (externalGroup?.hasRecruitmentCriteria) throw new Error('Existing external group has device filters; inspect before reusing');
  const internalBefore = JSON.stringify(groupSummaries.filter(row => row.isInternalGroup));
  const productionBefore = JSON.stringify(await productionSnapshot());
  const betaLocale = betaLocales.find(row => row.attributes.locale === 'en-US');
  const buildLocale = buildLocales.find(row => row.attributes.locale === 'en-US');
  if (!betaLocale || !buildLocale) throw new Error('Expected existing en-US beta and build metadata');
  const description = 'Post activities you are about to start so people in your area can join.\n\nBrowse nearby activities, choose categories, join and comment, and keep upcoming and past meetups in one place. After meeting, share an experience with participant approval before publication.\n\nSign in with Google or Apple. For adults 18 and over.\nSupport: regularjohans@gmail.com';
  const whatsNew = 'Please test build 15 with another person:\n\n- Sign in with Google or Apple, then close and reopen the app. Returning members should open Activities.\n- Create or edit an activity with category pills, a meeting time and a duration. Join, like and comment from the other phone.\n- Check Profile notification preferences and activity notifications.\n- Try meetup confirmation, including retrying after location permission was denied.\n- Share a meetup experience. Each participant should receive a request, preview the current text and approve or decline before it becomes public.\n- Check the Activities, Posts and Meetups tabs, profile, reporting and blocking.\n\nSend feedback through TestFlight or to regularjohans@gmail.com. Include your phone model and what happened.';
  writableResources.add(`PATCH /v1/betaAppLocalizations/${betaLocale.id}`);
  writableResources.add(`PATCH /v1/betaBuildLocalizations/${buildLocale.id}`);
  if (betaLocale.attributes.description !== description) await api(`/v1/betaAppLocalizations/${betaLocale.id}`, { method: 'PATCH', body: { data: { type: 'betaAppLocalizations', id: betaLocale.id, attributes: { description } } } });
  if (buildLocale.attributes.whatsNew !== whatsNew) await api(`/v1/betaBuildLocalizations/${buildLocale.id}`, { method: 'PATCH', body: { data: { type: 'betaBuildLocalizations', id: buildLocale.id, attributes: { whatsNew } } } });
  if (!externalGroup) {
    writableResources.add('POST /v1/betaGroups');
    const created = (await api('/v1/betaGroups', { method: 'POST', body: { data: { type: 'betaGroups', attributes: {
      name: externalGroupName, isInternalGroup: false, publicLinkEnabled: false, publicLinkLimitEnabled: true, publicLinkLimit: 50, feedbackEnabled: true,
    }, relationships: { app: { data: { type: 'apps', id: appId } } } } } })).data;
    externalGroup = { id: created.id, ...created.attributes, selectedBuildAssigned: false };
  }
  const groupPath = `/v1/betaGroups/${externalGroup.id}`;
  writableResources.add(`POST ${groupPath}/relationships/builds`);
  writableResources.add(`PATCH ${groupPath}`);
  if (!externalGroup.selectedBuildAssigned) {
    try {
      await api(`${groupPath}/relationships/builds`, { method: 'POST', body: { data: [{ type: 'builds', id: buildId }] } });
    } catch (error) {
      if (error.status !== 409) throw error;
      preparationHolds.push({ step: 'Assign build 15 to external group', reason: error.message });
    }
  }
  try {
    await api(groupPath, { method: 'PATCH', body: { data: { type: 'betaGroups', id: externalGroup.id, attributes: { publicLinkEnabled: true, publicLinkLimitEnabled: true, publicLinkLimit: 50 } } } });
  } catch (error) {
    if (error.status !== 409) throw error;
    preparationHolds.push({ step: 'Enable public TestFlight invitation', reason: error.message });
  }
  groupSummaries = await readGroups();
  externalGroup = groupSummaries.find(row => row.id === externalGroup.id);
  if (externalGroup.hasRecruitmentCriteria) throw new Error('Unexpected device filters on external group');
  betaDetail = (await api(`/v1/builds/${buildId}/buildBetaDetail`)).data;
  betaLocales = await all(`/v1/apps/${appId}/betaAppLocalizations?limit=200`);
  buildLocales = await all(`/v1/builds/${buildId}/betaBuildLocalizations?limit=200`);
  if (internalBefore !== JSON.stringify(groupSummaries.filter(row => row.isInternalGroup))) throw new Error('Internal tester group changed unexpectedly');
  if (productionBefore !== JSON.stringify(await productionSnapshot())) throw new Error('Production draft or territory settings changed unexpectedly');
}
const report = {
  mode, checkedAt: new Date().toISOString(), app: { id: appId, bundleId, name: app.attributes.name, primaryLocale: app.attributes.primaryLocale },
  build: { id: buildId, ...build.attributes, betaDetailId: betaDetail.id, ...betaDetail.attributes }, groups: groupSummaries,
  betaReview: contactSummary(betaReview), productionReviewContact: contactSummary(productionContact),
  betaLocales: betaLocales.map(row => ({ id: row.id, ...row.attributes })),
  buildLocales: buildLocales.map(row => ({ id: row.id, ...row.attributes })),
  betaSubmission: betaSubmission ? { id: betaSubmission.id, ...betaSubmission.attributes } : null,
  productionDraft: { id: version.id, version: version.attributes.versionString, state: version.attributes.appStoreState, releaseType: version.attributes.releaseType, selectedBuildId: selected?.id },
  availability: { chinaMainlandExcluded: territories.find(row => row.relationships?.territory?.data?.id === 'CHN')?.attributes.available === false, territoryCount: territories.length, availableInNewTerritories: availability.attributes.availableInNewTerritories },
  externalInvitation: externalGroup ? { groupId: externalGroup.id, name: externalGroup.name, publicLink: externalGroup.publicLink,
    publicLinkEnabled: externalGroup.publicLinkEnabled, publicLinkLimit: externalGroup.publicLinkLimit, publicLinkLimitEnabled: externalGroup.publicLinkLimitEnabled,
    selectedBuildAssigned: externalGroup.selectedBuildAssigned, hasRecruitmentCriteria: externalGroup.hasRecruitmentCriteria,
    usableForTesting: externalGroup.publicLinkEnabled === true && externalGroup.selectedBuildAssigned && betaDetail.attributes.externalBuildState === 'IN_BETA_TESTING' } : null,
  preparationHolds, credentialsRequestedOrRead: false, mutationsPerformed: mutations.length > 0, mutations,
  productionDraftAndTerritoriesUnchanged: mode === 'prepare' ? true : null,
  internalTesterGroupUnchanged: mode === 'prepare' ? true : null,
  reviewerAccessVerified: false, betaReviewSubmitted: false,
  remainingReviewBlocker: 'A working dedicated Google or Apple reviewer account must replace the obsolete app email/password review route in the designated demo account fields. Social sign-in is required; no reviewer access has been verified. Do not submit beta review yet.',
};
await mkdir('work/external-testflight-build15', { recursive: true });
await writeFile(`work/external-testflight-build15/${mode}.json`, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
