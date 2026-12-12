// Checks that the App Store Connect API key works before the long Xcode build.
// Prints only HTTP status codes and app/bundle IDs, never the key.
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const { ASC_KEY_ID, ASC_ISSUER_ID, KEY_PATH } = process.env;
const pem = readFileSync(KEY_PATH, 'utf8');
const lines = pem.trim().split(/\r?\n/);
console.log(`key file: ${lines.length} lines, first line "${lines[0]}", last line "${lines[lines.length - 1]}"`);
const key = createPrivateKey(pem);
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const makeJwt = (kid) => {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'ES256', kid, typ: 'JWT' });
  const body = b64({ iss: ASC_ISSUER_ID, iat: now - 30, exp: now + 600, aud: 'appstoreconnect-v1' });
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${sig}`;
};
// If the expected key ID is rejected, find out which of the team's key IDs this private key belongs to.
const probe = async (kid) => (await fetch('https://api.appstoreconnect.apple.com/v1/apps?limit=1', { headers: { Authorization: `Bearer ${makeJwt(kid)}` } })).status;
const first = await probe(ASC_KEY_ID);
console.log(`expected key ID ${ASC_KEY_ID}: HTTP ${first}`);
if (first === 401) {
  for (const kid of (process.env.OTHER_KEY_IDS || '').split(',').filter(Boolean)) console.log(`key ID ${kid}: HTTP ${await probe(kid)}`);
}
const jwt = makeJwt(ASC_KEY_ID);
for (const path of ['/v1/apps?filter[bundleId]=net.aleeclub.app', '/v1/bundleIds?filter[identifier]=net.aleeclub.app', '/v1/devices?limit=1', '/v1/certificates?limit=50']) {
  const r = await fetch(`https://api.appstoreconnect.apple.com${path}`, { headers: { Authorization: `Bearer ${jwt}` } });
  const j = await r.json().catch(() => ({}));
  const info = path.startsWith('/v1/certificates')
    ? (j.data || []).map((c) => c.attributes.certificateType).join(',')
    : (j.data || []).map((d) => d.id).join(',');
  console.log(`${r.status} ${path.split('?')[0]} -> ${j.errors ? JSON.stringify(j.errors[0].title) : `${(j.data || []).length} items ${info}`}`);
  if (r.status === 401) process.exitCode = 1;
}
