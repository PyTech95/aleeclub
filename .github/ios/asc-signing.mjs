// Creates (setup) or removes (cleanup) a short-lived Apple Distribution certificate and an
// App Store provisioning profile through the App Store Connect API, so CI can sign without
// a Mac, without registered devices and without storing a certificate.
// Usage: node asc-signing.mjs setup|cleanup   (env: ASC_KEY_ID, ASC_ISSUER_ID, KEY_PATH, BUNDLE_ID, OUT_DIR)
import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const { ASC_KEY_ID, ASC_ISSUER_ID, KEY_PATH, BUNDLE_ID, OUT_DIR } = process.env;
const API = 'https://api.appstoreconnect.apple.com';
const key = createPrivateKey(readFileSync(KEY_PATH, 'utf8'));
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' });
  const body = b64({ iss: ASC_ISSUER_ID, iat: now - 30, exp: now + 900, aud: 'appstoreconnect-v1' });
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${sig}`;
};
const api = async (method, path, data) => {
  const r = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${jwt()}`, 'Content-Type': 'application/json' },
    body: data ? JSON.stringify({ data }) : undefined,
  });
  const j = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${path.split('?')[0]} -> HTTP ${r.status} ${JSON.stringify(j.errors || j)}`);
  return j;
};
const state = join(OUT_DIR, 'signing-ids.json');

if (process.argv[2] === 'cleanup') {
  if (!existsSync(state)) process.exit(0);
  const { certId, profileId } = JSON.parse(readFileSync(state, 'utf8'));
  for (const [what, path] of [['profile', `/v1/profiles/${profileId}`], ['certificate', `/v1/certificates/${certId}`]]) {
    try { await api('DELETE', path); console.log(`removed ${what}`); } catch (e) { console.log(`could not remove ${what}: ${e.message}`); }
  }
  process.exit(0);
}

// 1. Bundle ID and the capabilities the app's entitlements need.
const bundle = (await api('GET', `/v1/bundleIds?filter[identifier]=${BUNDLE_ID}&filter[platform]=IOS`)).data
  .find((b) => b.attributes.identifier === BUNDLE_ID);
if (!bundle) throw new Error(`Bundle ID ${BUNDLE_ID} is not registered`);
const caps = (await api('GET', `/v1/bundleIds/${bundle.id}/bundleIdCapabilities`)).data.map((c) => c.attributes.capabilityType);
console.log(`bundle ${BUNDLE_ID} capabilities: ${caps.join(', ') || 'none'}`);
for (const cap of ['PUSH_NOTIFICATIONS', 'APPLE_ID_AUTH']) {
  if (caps.includes(cap)) continue;
  const attributes = { capabilityType: cap };
  if (cap === 'APPLE_ID_AUTH') attributes.settings = [{ key: 'APPLE_ID_AUTH_APP_CONSENT', options: [{ key: 'PRIMARY_APP_CONSENT' }] }];
  await api('POST', '/v1/bundleIdCapabilities', { type: 'bundleIdCapabilities', attributes, relationships: { bundleId: { data: { type: 'bundleIds', id: bundle.id } } } });
  console.log(`enabled ${cap}`);
}

// 2. New key pair + CSR -> Apple Distribution certificate.
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const keyFile = join(OUT_DIR, 'dist-key.pem');
writeFileSync(keyFile, privateKey, { mode: 0o600 });
const csr = execFileSync('openssl', ['req', '-new', '-key', keyFile, '-subj', '/CN=Alee Club CI/O=PYTECH DIGITAL PRIVATE LIMITED/C=IN']).toString();
const cert = (await api('POST', '/v1/certificates', { type: 'certificates', attributes: { certificateType: 'DISTRIBUTION', csrContent: csr } })).data;
writeFileSync(join(OUT_DIR, 'dist.cer'), Buffer.from(cert.attributes.certificateContent, 'base64'));
writeFileSync(state, JSON.stringify({ certId: cert.id }));
console.log(`created distribution certificate (expires ${cert.attributes.expirationDate})`);

// 3. App Store provisioning profile for this certificate.
const name = `Alee Club CI ${process.env.GITHUB_RUN_ID || Date.now()}`;
const profile = (await api('POST', '/v1/profiles', {
  type: 'profiles',
  attributes: { name, profileType: 'IOS_APP_STORE' },
  relationships: {
    bundleId: { data: { type: 'bundleIds', id: bundle.id } },
    certificates: { data: [{ type: 'certificates', id: cert.id }] },
  },
})).data;
writeFileSync(join(OUT_DIR, 'profile.mobileprovision'), Buffer.from(profile.attributes.profileContent, 'base64'));
writeFileSync(state, JSON.stringify({ certId: cert.id, profileId: profile.id }));
console.log(`created App Store profile "${name}"`);
if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `PROFILE_NAME=${name}\nPROFILE_UUID=${profile.attributes.uuid}\n`);
