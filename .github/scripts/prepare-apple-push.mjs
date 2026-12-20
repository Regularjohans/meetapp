import { writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { SignJWT, importPKCS8 } from 'jose';

const bundleIdentifier = 'app.wannajoin.mobile';
const profileName = 'WannaJoin_AppStore_Push';
const required = name => {
  if (!process.env[name]) throw new Error(`Missing ${name}`);
  return process.env[name];
};
const key = await importPKCS8(Buffer.from(required('APP_STORE_CONNECT_API_KEY_BASE64'), 'base64').toString(), 'ES256');
const token = await new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: required('APP_STORE_CONNECT_API_KEY_ID'), typ: 'JWT' })
  .setIssuer(required('APP_STORE_CONNECT_ISSUER_ID')).setAudience('appstoreconnect-v1').setIssuedAt().setExpirationTime('15m').sign(key);
async function api(path, body) {
  const response = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`Apple API ${response.status}: ${(data.errors || []).map(e => `${e.code}: ${e.title}`).join('; ')}`);
  return data;
}
const bundles = await api(`/v1/bundleIds?filter[identifier]=${encodeURIComponent(bundleIdentifier)}`);
if (bundles.data.length !== 1 || bundles.data[0].attributes.identifier !== bundleIdentifier) throw new Error('Expected one matching Wanna Join app ID');
const bundleId = bundles.data[0].id;
const existing = await api(`/v1/profiles?filter[name]=${encodeURIComponent(required('APPLE_PROVISIONING_PROFILE_NAME'))}&include=certificates,bundleId`);
const source = existing.data.find(p => p.relationships.bundleId.data.id === bundleId && p.attributes.profileType === 'IOS_APP_STORE');
if (!source) throw new Error('Matching existing distribution profile not found; no changes made');
const certificates = source.relationships.certificates.data;
if (!certificates?.length) throw new Error('Existing profile has no signing certificate');
for (const cert of certificates) {
  const metadata = existing.included?.find(item => item.type === 'certificates' && item.id === cert.id);
  if (!metadata || Date.parse(metadata.attributes.expirationDate) <= Date.now()) throw new Error('Existing signing certificate expired or could not be verified');
}
const capabilities = await api(`/v1/bundleIds/${bundleId}/bundleIdCapabilities`);
if (!capabilities.data.some(c => c.attributes.capabilityType === 'PUSH_NOTIFICATIONS')) {
  await api('/v1/bundleIdCapabilities', { data: { type:'bundleIdCapabilities', attributes:{capabilityType:'PUSH_NOTIFICATIONS'}, relationships:{bundleId:{data:{type:'bundleIds',id:bundleId}}} } });
}
const readyProfiles = await api(`/v1/profiles?filter[name]=${encodeURIComponent(profileName)}&include=bundleId`);
let profile = readyProfiles.data.find(p => p.relationships.bundleId.data.id === bundleId && p.attributes.profileState === 'ACTIVE' && Date.parse(p.attributes.expirationDate) > Date.now());
if (!profile) {
  profile = (await api('/v1/profiles', { data: { type:'profiles', attributes:{name:profileName,profileType:'IOS_APP_STORE'}, relationships:{bundleId:{data:{type:'bundleIds',id:bundleId}},certificates:{data:certificates}}} })).data;
}
await mkdir('work/apple-push-profile', {recursive:true});
const path = 'work/apple-push-profile/WannaJoin_AppStore_Push.mobileprovision';
await writeFile(path, Buffer.from(profile.attributes.profileContent,'base64'), {mode:0o600});
execFileSync('security',['cms','-D','-i',path,'-o','work/apple-push-profile/profile.plist'],{stdio:'ignore'});
const entitlement = execFileSync('/usr/libexec/PlistBuddy',['-c','Print :Entitlements:aps-environment','work/apple-push-profile/profile.plist'],{encoding:'utf8'}).trim();
const appId = execFileSync('/usr/libexec/PlistBuddy',['-c','Print :Entitlements:application-identifier','work/apple-push-profile/profile.plist'],{encoding:'utf8'}).trim();
if (entitlement !== 'production' || appId !== `25WN6K2H3T.${bundleIdentifier}`) throw new Error('New provisioning profile does not have the required app and production push entitlement');
await writeFile('work/apple-push-profile/metadata.json',JSON.stringify({bundleIdentifier,profileId:profile.id,profileName:profile.attributes.name,uuid:profile.attributes.uuid,expires:profile.attributes.expirationDate,pushEnvironment:entitlement},null,2)+'\n');
console.log('Enabled Wanna Join Push Notifications and verified the production distribution profile.');
