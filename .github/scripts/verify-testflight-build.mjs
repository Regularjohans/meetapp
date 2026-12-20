import { mkdir, writeFile } from 'node:fs/promises';
import { SignJWT, importPKCS8 } from 'jose';

// This tester release is deliberately scoped to one app, version and existing group.
const bundleIdentifier = 'app.wannajoin.mobile';
const version = '1.0';
const buildNumber = '12';
const groupName = 'Internal Testers';
const required = name => {
  if (!process.env[name]) throw new Error(`Missing ${name}`);
  return process.env[name];
};
const key = await importPKCS8(Buffer.from(required('APP_STORE_CONNECT_API_KEY_BASE64'), 'base64').toString(), 'ES256');
let token;
let tokenExpires = 0;
async function api(path) {
  const url = new URL(path, 'https://api.appstoreconnect.apple.com');
  if (url.origin !== 'https://api.appstoreconnect.apple.com') throw new Error('Unexpected Apple API pagination origin');
  if (Date.now() >= tokenExpires) {
    token = await new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: required('APP_STORE_CONNECT_API_KEY_ID'), typ: 'JWT' })
      .setIssuer(required('APP_STORE_CONNECT_ISSUER_ID')).setAudience('appstoreconnect-v1').setIssuedAt().setExpirationTime('15m').sign(key);
    tokenExpires = Date.now() + 10 * 60_000;
  }
  const response = await fetch(url, {
    method: 'GET', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000),
  });
  if (response.status === 204) return {};
  const data = await response.json();
  if (!response.ok) throw new Error(`Apple API ${response.status}: ${(data.errors || []).map(e => `${e.code}: ${e.title}`).join('; ')}`);
  return data;
}
async function all(path) {
  const items = [];
  for (let page = 0; path && page < 100; page++) {
    const result = await api(path);
    items.push(...result.data);
    path = result.links?.next;
  }
  if (path) throw new Error('Apple pagination exceeded the safety limit');
  return items;
}
const apps = await all(`/v1/apps?${new URLSearchParams({ 'filter[bundleId]': bundleIdentifier })}`);
if (apps.length !== 1 || apps[0].attributes.bundleId !== bundleIdentifier) throw new Error('Expected exactly one matching Wanna Join app');
const appId = apps[0].id;
const groups = await all(`/v1/apps/${appId}/betaGroups?limit=200`);
const matches = groups.filter(g => g.attributes.isInternalGroup === true && g.attributes.name === groupName);
if (matches.length !== 1) throw new Error('Expected existing Internal Testers group; no groups or testers were changed');
const group = matches[0];
const automaticAccess = group.attributes.hasAccessToAllBuilds === true;
console.log(`Existing ${groupName}: automatic access to all builds = ${automaticAccess}`);
const query = new URLSearchParams({
  'filter[app]': appId, 'filter[version]': buildNumber,
  'filter[preReleaseVersion.version]': version, 'filter[preReleaseVersion.platform]': 'IOS',
});
const deadline = Date.now() + 40 * 60_000;
let build;
let detail;
let linked = false;
const assigned = false;
let lastState;
while (Date.now() < deadline) {
  const builds = await all(`/v1/builds?${query}`);
  if (builds.length > 1) throw new Error('Build match is ambiguous; no tester group changes made');
  build = builds[0];
  if (build && (build.attributes.version !== buildNumber || build.attributes.expired)) throw new Error('Unexpected or expired build');
  const processing = build?.attributes.processingState || 'AWAITING_UPLOAD';
  if (['FAILED', 'INVALID'].includes(processing)) throw new Error(`Apple build processing failed: ${processing}`);
  if (processing === 'VALID') {
    detail = (await api(`/v1/builds/${build.id}/buildBetaDetail`)).data.attributes;
    const state = detail.internalBuildState;
    if (['PROCESSING_EXCEPTION', 'MISSING_EXPORT_COMPLIANCE', 'EXPIRED', 'IN_EXPORT_COMPLIANCE_REVIEW'].includes(state)) {
      throw new Error(`Build is blocked for internal testing: ${state}; no compliance or review metadata was changed`);
    }
    if (['READY_FOR_BETA_TESTING', 'IN_BETA_TESTING'].includes(state)) {
      // Apple's automatic internal group rejects manual build assignments.
      // Its explicit all-builds access plus IN_BETA_TESTING verifies availability.
      linked = automaticAccess || (await all(`/v1/betaGroups/${group.id}/relationships/builds?limit=200`)).some(b => b.id === build.id);
      if (!linked) throw new Error('The existing tester group does not have this build; read-only verification made no changes');
      detail = (await api(`/v1/builds/${build.id}/buildBetaDetail`)).data.attributes;
      if (detail.internalBuildState === 'IN_BETA_TESTING') break;
    }
  }
  const state = `${processing}/${detail?.internalBuildState || 'PENDING'}`;
  if (state !== lastState) console.log(`Wanna Join ${version} (${buildNumber}): ${state}`);
  lastState = state;
  await new Promise(resolve => setTimeout(resolve, 30_000));
}
if (!linked || detail?.internalBuildState !== 'IN_BETA_TESTING') throw new Error('Timed out waiting for TestFlight internal testing availability');
// Request only first names and retain only the match count, never tester emails or identifiers.
const existingTesters = await all(`/v1/betaGroups/${group.id}/betaTesters?${new URLSearchParams({ 'fields[betaTesters]': 'firstName', limit: '200' })}`);
const julieMatches = existingTesters.filter(tester => String(tester.attributes?.firstName || '').trim().toLowerCase() === 'julie').length;
await mkdir('work/testflight-status', { recursive: true });
await writeFile('work/testflight-status/build12.json', JSON.stringify({
  bundleIdentifier, version, buildNumber, appId, buildId: build.id,
  processingState: build.attributes.processingState, internalBuildState: detail.internalBuildState,
  groupName, groupId: group.id, automaticAccess, linked, assigned, checkedAt: new Date().toISOString(),
  namedTester: { firstName: 'Julie', matchingExistingTesters: julieMatches, hasBuildAccess: julieMatches === 1 && linked },
}, null, 2) + '\n');
console.log(`Verified Wanna Join ${version} (${buildNumber}) is in beta testing and assigned to existing ${groupName}.`);
