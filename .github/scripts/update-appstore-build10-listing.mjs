import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { SignJWT, importPKCS8 } from 'jose';

const bundleIdentifier = 'app.wannajoin.mobile';
const assetDirectory = 'store-assets/screenshots/build9-apple';
const required = name => {
  if (!process.env[name]) throw new Error(`Missing ${name}`);
  return process.env[name];
};
const key = await importPKCS8(Buffer.from(required('APP_STORE_CONNECT_API_KEY_BASE64'), 'base64').toString(), 'ES256');
let token, refreshAt = 0;
async function api(path, method = 'GET', body) {
  const url = new URL(path, 'https://api.appstoreconnect.apple.com');
  if (url.origin !== 'https://api.appstoreconnect.apple.com') throw new Error('Unexpected API origin');
  if (Date.now() >= refreshAt) {
    token = await new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: required('APP_STORE_CONNECT_API_KEY_ID'), typ: 'JWT' })
      .setIssuer(required('APP_STORE_CONNECT_ISSUER_ID')).setAudience('appstoreconnect-v1').setIssuedAt().setExpirationTime('15m').sign(key);
    refreshAt = Date.now() + 10 * 60_000;
  }
  const response = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30_000) });
  if (response.status === 204) return {};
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
const metadata = JSON.parse(await readFile(`${assetDirectory}/metadata.json`, 'utf8'));
if (!metadata.description || metadata.description.length > 4000 || !metadata.reviewNotes || metadata.reviewNotes.length > 4000) throw new Error('Invalid listing copy length');
const plans = [
  { displayType: 'APP_IPHONE_61', width: 1206, height: 2622, files: ['ios-activities.png', 'ios-posts.png', 'ios-meetups.png'] },
  { displayType: 'APP_IPAD_PRO_3GEN_129', width: 2048, height: 2732, files: ['ipad-activities.png'] },
];
for (const plan of plans) {
  plan.assets = [];
  for (const file of plan.files) {
    const bytes = await readFile(`${assetDirectory}/${file}`);
    if (!bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) || bytes.readUInt32BE(16) !== plan.width || bytes.readUInt32BE(20) !== plan.height) throw new Error(`Unexpected PNG dimensions: ${file}`);
    plan.assets.push({ file, name: `build9-${file}`, bytes, checksum: createHash('md5').update(bytes).digest('hex') });
  }
}
const apps = await all(`/v1/apps?${new URLSearchParams({ 'filter[bundleId]': bundleIdentifier })}`);
if (apps.length !== 1 || apps[0].attributes.bundleId !== bundleIdentifier) throw new Error('Expected exactly one Wanna Join app');
const appId = apps[0].id;
const versions = await all(`/v1/apps/${appId}/appStoreVersions?${new URLSearchParams({ 'filter[platform]': 'IOS', 'filter[versionString]': '1.0' })}`);
if (versions.length !== 1) throw new Error('Expected exactly one iOS 1.0 draft');
const versionId = versions[0].id;
async function verifyDraft(waitForSelection = false) {
  const deadline = Date.now() + 20 * 60_000;
  while (true) {
    const version = (await api(`/v1/appStoreVersions/${versionId}`)).data;
    const build = (await api(`/v1/appStoreVersions/${versionId}/build`)).data;
    if (version.attributes.versionString !== '1.0' || version.attributes.platform !== 'IOS' || version.attributes.appStoreState !== 'PREPARE_FOR_SUBMISSION' || version.attributes.releaseType !== 'MANUAL') throw new Error('Expected manual-release iOS 1.0 draft');
    if (build?.attributes.version === '10' && build.attributes.processingState === 'VALID') return;
    if (!waitForSelection || Date.now() >= deadline || build?.attributes.version !== '9') throw new Error('Expected valid build 10 selected; listing update stopped');
    await new Promise(resolve => setTimeout(resolve, 30_000));
  }
}
await verifyDraft(true);
const locales = await all(`/v1/appStoreVersions/${versionId}/appStoreVersionLocalizations?${new URLSearchParams({ 'filter[locale]': 'en-US' })}`);
if (locales.length !== 1 || locales[0].attributes.locale !== 'en-US') throw new Error('Expected existing en-US locale');
const locale = locales[0];
const review = (await api(`/v1/appStoreVersions/${versionId}/appStoreReviewDetail`)).data;
if (!review?.id) throw new Error('Existing review detail is required; no contacts or credentials will be created');
const protectedReviewFields = ['contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail', 'demoAccountName', 'demoAccountPassword', 'demoAccountRequired'];
const originalPrivateFields = JSON.stringify(protectedReviewFields.map(name => review.attributes[name] ?? null));
const sets = await all(`/v1/appStoreVersionLocalizations/${locale.id}/appScreenshotSets?limit=200`);
for (const plan of plans) {
  const matches = sets.filter(set => set.attributes.screenshotDisplayType === plan.displayType);
  if (matches.length !== 1) throw new Error(`Expected existing screenshot set ${plan.displayType}`);
  plan.setId = matches[0].id;
  plan.original = await all(`/v1/appScreenshotSets/${plan.setId}/appScreenshots?limit=200`);
  if (plan.original.length + plan.assets.length > 10) throw new Error('Insufficient screenshot slots to preserve originals during upload');
  plan.newIds = [];
}
async function waitForImage(id, asset, plan) {
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    const image = (await api(`/v1/appScreenshots/${id}`)).data;
    const state = image.attributes.assetDeliveryState?.state;
    if (state === 'FAILED') throw new Error(`Apple rejected screenshot ${asset.file}`);
    if (state === 'COMPLETE') {
      if (image.attributes.sourceFileChecksum !== asset.checksum || image.attributes.imageAsset?.width !== plan.width || image.attributes.imageAsset?.height !== plan.height) throw new Error(`Screenshot verification failed: ${asset.file}`);
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  throw new Error(`Screenshot processing timed out: ${asset.file}`);
}
for (const plan of plans) {
  for (const asset of plan.assets) {
    let image = plan.original.find(row => row.attributes.fileName === asset.name && row.attributes.sourceFileChecksum === asset.checksum && row.attributes.assetDeliveryState?.state === 'COMPLETE');
    if (!image) {
      image = (await api('/v1/appScreenshots', 'POST', { data: { type: 'appScreenshots', attributes: { fileName: asset.name, fileSize: asset.bytes.length }, relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: plan.setId } } } } })).data;
      const operations = image.attributes.uploadOperations;
      if (!operations?.length) throw new Error('Apple did not return screenshot upload operations');
      let covered = 0;
      for (const op of [...operations].sort((a, b) => a.offset - b.offset)) {
        if (op.method !== 'PUT' || new URL(op.url).protocol !== 'https:' || !Number.isInteger(op.offset) || !Number.isInteger(op.length) || op.offset !== covered || op.length <= 0 || op.offset + op.length > asset.bytes.length) throw new Error('Unexpected screenshot upload operation');
        covered += op.length;
        const response = await fetch(op.url, { method: op.method, headers: Object.fromEntries(op.requestHeaders.map(h => [h.name, h.value])), body: asset.bytes.subarray(op.offset, op.offset + op.length), signal: AbortSignal.timeout(60_000) });
        if (!response.ok) throw new Error(`Screenshot upload failed (${response.status})`);
      }
      if (covered !== asset.bytes.length) throw new Error('Screenshot upload parts did not cover the entire file');
      await api(`/v1/appScreenshots/${image.id}`, 'PATCH', { data: { type: 'appScreenshots', id: image.id, attributes: { uploaded: true, sourceFileChecksum: asset.checksum } } });
    }
    await waitForImage(image.id, asset, plan);
    plan.newIds.push(image.id);
    console.log(`Apple verified ${asset.file} COMPLETE (${plan.width}x${plan.height}).`);
  }
}
// Every replacement in both device sets is now COMPLETE. Only now remove originals.
await verifyDraft();
for (const plan of plans) {
  const current = await all(`/v1/appScreenshotSets/${plan.setId}/appScreenshots?limit=200`);
  const expected = new Set([...plan.original.map(row => row.id), ...plan.newIds]);
  if (current.length !== expected.size || current.some(row => !expected.has(row.id))) throw new Error('Screenshots changed concurrently; originals retained');
}
for (const plan of plans) {
  for (const image of plan.original) {
    if (!plan.newIds.includes(image.id)) await api(`/v1/appScreenshots/${image.id}`, 'DELETE');
  }
  await api(`/v1/appScreenshotSets/${plan.setId}/relationships/appScreenshots`, 'PATCH', { data: plan.newIds.map(id => ({ type: 'appScreenshots', id })) });
  const final = await all(`/v1/appScreenshotSets/${plan.setId}/appScreenshots?limit=200`);
  if (JSON.stringify(final.map(row => row.id)) !== JSON.stringify(plan.newIds) || final.some(row => row.attributes.assetDeliveryState?.state !== 'COMPLETE')) throw new Error('Final screenshot order or delivery state could not be verified');
}
await api(`/v1/appStoreVersionLocalizations/${locale.id}`, 'PATCH', { data: { type: 'appStoreVersionLocalizations', id: locale.id, attributes: { description: metadata.description } } });
await api(`/v1/appStoreReviewDetails/${review.id}`, 'PATCH', { data: { type: 'appStoreReviewDetails', id: review.id, attributes: { notes: metadata.reviewNotes } } });
const savedLocale = (await api(`/v1/appStoreVersionLocalizations/${locale.id}`)).data;
const savedReview = (await api(`/v1/appStoreReviewDetails/${review.id}`)).data;
if (savedLocale.attributes.description !== metadata.description || savedReview.attributes.notes !== metadata.reviewNotes) throw new Error('Listing copy update could not be verified');
if (JSON.stringify(protectedReviewFields.map(name => savedReview.attributes[name] ?? null)) !== originalPrivateFields) throw new Error('Protected reviewer fields changed unexpectedly');
for (const name of ['keywords', 'marketingUrl', 'promotionalText', 'supportUrl', 'whatsNew']) {
  if (savedLocale.attributes[name] !== locale.attributes[name]) throw new Error(`Unrequested locale field changed: ${name}`);
}
await verifyDraft();
await mkdir('work/appstore-build10-listing', { recursive: true });
const report = { bundleIdentifier, appId, versionId, locale: 'en-US', build: '10', state: 'PREPARE_FOR_SUBMISSION', releaseType: 'MANUAL',
  description: metadata.description, reviewNotes: metadata.reviewNotes, reviewerContactsAndCredentialsPreserved: true,
  screenshots: plans.map(plan => ({ displayType: plan.displayType, width: plan.width, height: plan.height, files: plan.files, ids: plan.newIds, deliveryState: 'COMPLETE' })), checkedAt: new Date().toISOString() };
await writeFile('work/appstore-build10-listing/verified.json', JSON.stringify(report, null, 2) + '\n');
console.log('Verified current build 10 screenshots, public description and reviewer walkthrough. Draft remains unsubmitted.');
