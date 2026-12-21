import { mkdir, writeFile } from 'node:fs/promises';
import { SignJWT, importPKCS8 } from 'jose';

const bundleIdentifier = 'app.wannajoin.mobile';
const required = name => {
  if (!process.env[name]) throw new Error(`Missing ${name}`);
  return process.env[name];
};
const key = await importPKCS8(Buffer.from(required('APP_STORE_CONNECT_API_KEY_BASE64'), 'base64').toString(), 'ES256');
const token = await new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: required('APP_STORE_CONNECT_API_KEY_ID'), typ: 'JWT' })
  .setIssuer(required('APP_STORE_CONNECT_ISSUER_ID')).setAudience('appstoreconnect-v1').setIssuedAt().setExpirationTime('15m').sign(key);
async function api(path) {
  const url = new URL(path, 'https://api.appstoreconnect.apple.com');
  if (url.origin !== 'https://api.appstoreconnect.apple.com') throw new Error('Unexpected API origin');
  const response = await fetch(url, { method: 'GET', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000) });
  const data = await response.json();
  if (!response.ok) throw new Error(`Apple API ${response.status}: ${(data.errors || []).map(e => `${e.code}: ${e.title}`).join('; ')}`);
  return data;
}
async function all(path) {
  const items = [];
  for (let page = 0; path && page < 100; page++) {
    const response = await api(path);
    items.push(...response.data);
    path = response.links?.next;
  }
  if (path) throw new Error('Pagination limit exceeded');
  return items;
}
const unavailable = [];
async function optional(label, fn, fallback = null) {
  try { return await fn(); } catch (error) { unavailable.push({ section: label, error: error.message }); return fallback; }
}
const apps = await all(`/v1/apps?${new URLSearchParams({ 'filter[bundleId]': bundleIdentifier })}`);
if (apps.length !== 1 || apps[0].attributes.bundleId !== bundleIdentifier) throw new Error('Expected exactly one Wanna Join app');
const app = apps[0];
const versions = await all(`/v1/apps/${app.id}/appStoreVersions?${new URLSearchParams({ 'filter[platform]': 'IOS', limit: '200' })}`);
if (process.env.REVIEWER_FIELDS_ONLY === 'true') {
  const candidates = versions.filter(version => version.attributes.versionString === '1.0');
  if (app.id !== '6849314407' || candidates.length !== 1) throw new Error('Expected the existing Wanna Join iOS 1.0 version');
  const fields = type => new URLSearchParams({ [`fields[${type}]`]: 'demoAccountName,demoAccountPassword' });
  const presence = async (path, type) => {
    const attributes = (await api(`${path}?${fields(type)}`)).data?.attributes;
    return { usernameMatchesExpected: attributes?.demoAccountName === 'wannajoinsupport@gmail.com',
      passwordPresent: typeof attributes?.demoAccountPassword === 'string' && attributes.demoAccountPassword.trim().length > 0 };
  };
  const production = await presence(`/v1/appStoreVersions/${candidates[0].id}/appStoreReviewDetail`, 'appStoreReviewDetails');
  const beta = await presence(`/v1/apps/${app.id}/betaAppReviewDetail`, 'betaAppReviewDetails');
  const presenceReport = { productionUsernameMatchesExpected: production.usernameMatchesExpected,
    productionPasswordPresent: production.passwordPresent,
    betaUsernameMatchesExpected: beta.usernameMatchesExpected, betaPasswordPresent: beta.passwordPresent };
  await mkdir('work/appstore-readiness', { recursive: true });
  await writeFile('work/appstore-readiness/readiness.json', JSON.stringify(presenceReport, null, 2) + '\n');
  console.log(JSON.stringify(presenceReport, null, 2));
} else {
const report = {
  bundleIdentifier, appId: app.id, appName: app.attributes.name, primaryLocale: app.attributes.primaryLocale,
  contentRightsDeclaration: app.attributes.contentRightsDeclaration, checkedAt: new Date().toISOString(),
  versions: [], appInformation: [], submissions: [], build10: [], unavailable,
  limitations: ['This read-only API report does not establish agreement, pricing, privacy-label publication, or App Review correspondence status.'],
};
for (const version of versions) {
  const a = version.attributes;
  const entry = { id: version.id, version: a.versionString, state: a.appStoreState, appVersionState: a.appVersionState,
    releaseType: a.releaseType, copyrightPresent: Boolean(a.copyright), selectedBuild: null, locales: [], review: null };
  if (a.versionString === '1.0') {
    entry.selectedBuild = await optional('selectedBuild', async () => {
      const build = (await api(`/v1/appStoreVersions/${version.id}/build`)).data;
      return build ? { id: build.id, number: build.attributes.version, processingState: build.attributes.processingState, usesNonExemptEncryption: build.attributes.usesNonExemptEncryption } : null;
    });
    const locales = await all(`/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=200`);
    for (const locale of locales) {
      const info = locale.attributes;
      const screenshots = await all(`/v1/appStoreVersionLocalizations/${locale.id}/appScreenshotSets?limit=200`);
      const sets = [];
      for (const set of screenshots) {
        const images = await all(`/v1/appScreenshotSets/${set.id}/appScreenshots?limit=200`);
        sets.push({ displayType: set.attributes.screenshotDisplayType, count: images.length,
          images: images.map(image => ({ width: image.attributes.imageAsset?.width, height: image.attributes.imageAsset?.height,
            deliveryState: image.attributes.assetDeliveryState?.state || 'UNKNOWN' })) });
      }
      entry.locales.push({ locale: info.locale, description: info.description || null, descriptionLength: info.description?.length || 0,
        keywords: info.keywords || null, promotionalText: info.promotionalText || null, whatsNew: info.whatsNew || null, supportUrl: info.supportUrl || null,
        marketingUrl: info.marketingUrl || null, screenshots: sets });
    }
    entry.review = await optional('reviewDetail', async () => {
      const review = (await api(`/v1/appStoreVersions/${version.id}/appStoreReviewDetail`)).data?.attributes;
      if (!review) return null;
      return { contactPresent: Boolean(review.contactFirstName && review.contactLastName && review.contactPhone && review.contactEmail),
        demoAccountRequired: review.demoAccountRequired, demoUsernamePresent: Boolean(review.demoAccountName),
        demoPasswordPresent: Boolean(review.demoAccountPassword), notesPresent: Boolean(review.notes) };
    });
  }
  report.versions.push(entry);
}
const infos = await all(`/v1/apps/${app.id}/appInfos?limit=200`);
for (const info of infos) {
  const locales = await all(`/v1/appInfos/${info.id}/appInfoLocalizations?limit=200`);
  const categories = {};
  for (const name of ['primaryCategory', 'secondaryCategory']) {
    categories[name] = await optional(name, async () => (await api(`/v1/appInfos/${info.id}/${name}`)).data?.id || null);
  }
  report.appInformation.push({ id: info.id, state: info.attributes.appStoreState, appStoreAgeRating: info.attributes.appStoreAgeRating,
    ...categories, locales: locales.map(locale => ({ locale: locale.attributes.locale, name: locale.attributes.name,
      privacyPolicyUrl: locale.attributes.privacyPolicyUrl || null, subtitle: locale.attributes.subtitle || null })) });
}
report.submissions = await optional('reviewSubmissions', async () => (await all(`/v1/reviewSubmissions?${new URLSearchParams({ 'filter[app]': app.id, 'filter[platform]': 'IOS', limit: '200' })}`))
  .map(item => ({ id: item.id, ...item.attributes })), []);
report.build10 = (await all(`/v1/builds?${new URLSearchParams({ 'filter[app]': app.id, 'filter[version]': '10', 'filter[preReleaseVersion.version]': '1.0', 'filter[preReleaseVersion.platform]': 'IOS' })}`))
  .map(build => ({ id: build.id, number: build.attributes.version, processingState: build.attributes.processingState, usesNonExemptEncryption: build.attributes.usesNonExemptEncryption }));
await mkdir('work/appstore-readiness', { recursive: true });
await writeFile('work/appstore-readiness/readiness.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
}
