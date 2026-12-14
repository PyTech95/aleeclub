// Uploads App Store screenshots and fills App Review contact details for the version being prepared,
// through the App Store Connect API. The demo account password is NOT set here (typed by the owner).
// env: ASC_KEY_ID, ASC_ISSUER_ID, KEY_PATH, APP_ID, VERSION
import { createPrivateKey, sign, createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const { ASC_KEY_ID, ASC_ISSUER_ID, KEY_PATH, APP_ID, VERSION } = process.env;
const key = createPrivateKey(readFileSync(KEY_PATH, 'utf8'));
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' });
  const body = b64({ iss: ASC_ISSUER_ID, iat: now - 30, exp: now + 900, aud: 'appstoreconnect-v1' });
  return `${head}.${body}.${sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
};
const api = async (method, path, data) => {
  const r = await fetch('https://api.appstoreconnect.apple.com' + path, {
    method, headers: { Authorization: `Bearer ${jwt()}`, 'Content-Type': 'application/json' },
    body: data ? JSON.stringify({ data }) : undefined,
  });
  const j = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${path.split('?')[0]} -> HTTP ${r.status} ${JSON.stringify(j.errors || j).slice(0, 600)}`);
  return j;
};

const version = (await api('GET', `/v1/apps/${APP_ID}/appStoreVersions?filter[platform]=IOS&filter[versionString]=${VERSION}`)).data[0];
if (!version) throw new Error(`version ${VERSION} not found`);
console.log(`version ${VERSION}: ${version.attributes.appStoreState}`);
const locs = (await api('GET', `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`)).data;

// --- Screenshots ---
const SETS = [
  { type: 'APP_IPHONE_67', dir: 'store/appstore/screenshots-6.9' }, // 6.7"/6.9" (1320x2868)
  { type: 'APP_IPHONE_61', dir: 'store/appstore/screenshots-6.3' }, // 6.1"/6.3" (1206x2622)
];
for (const loc of locs) {
  const existing = (await api('GET', `/v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets`)).data;
  for (const { type, dir } of SETS) {
    try {
      let set = existing.find((s) => s.attributes.screenshotDisplayType === type);
      if (set) {
        for (const s of (await api('GET', `/v1/appScreenshotSets/${set.id}/appScreenshots`)).data) await api('DELETE', `/v1/appScreenshots/${s.id}`);
      } else {
        set = (await api('POST', '/v1/appScreenshotSets', { type: 'appScreenshotSets', attributes: { screenshotDisplayType: type }, relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: loc.id } } } })).data;
      }
      const files = readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
      for (const f of files) {
        const buf = readFileSync(join(dir, f));
        const shot = (await api('POST', '/v1/appScreenshots', { type: 'appScreenshots', attributes: { fileName: f, fileSize: buf.length }, relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set.id } } } })).data;
        for (const op of shot.attributes.uploadOperations) {
          const headers = Object.fromEntries((op.requestHeaders || []).map((h) => [h.name, h.value]));
          const r = await fetch(op.url, { method: op.method, headers, body: buf.subarray(op.offset, op.offset + op.length) });
          if (!r.ok) throw new Error(`upload part of ${f} -> HTTP ${r.status}`);
        }
        await api('PATCH', `/v1/appScreenshots/${shot.id}`, { type: 'appScreenshots', id: shot.id, attributes: { uploaded: true, sourceFileChecksum: createHash('md5').update(buf).digest('hex') } });
        console.log(`[${loc.attributes.locale}] ${type}: uploaded ${f}`);
      }
    } catch (e) {
      console.log(`[${loc.attributes.locale}] ${type}: FAILED ${e.message}`);
      process.exitCode = 1;
    }
  }
}

// --- App Review information (no password) ---
const detail = {
  contactFirstName: 'Rajeev', contactLastName: 'Kumar', contactPhone: '+919811126746', contactEmail: 'alee_club97@yahoo.co.in',
  demoAccountName: 'appreview@aleeclub.net', demoAccountRequired: true,
  notes: 'Alee Club is a talent and beauty pageant audition platform run in India. Users register for auditions/events, track their rounds and call letters, read results and star stories, and can vote for contestants for free (fan voting is never paid). Event registration fees are for real-world audition events and are paid via Razorpay (physical services, not digital content). Sign in with the demo account above (email + password on the login screen); Sign in with Apple and Google are also available. Account deletion: Profile tab > Delete account.',
};
try {
  const cur = await api('GET', `/v1/appStoreVersions/${version.id}/appStoreReviewDetail`).catch(() => ({}));
  if (cur.data) await api('PATCH', `/v1/appStoreReviewDetails/${cur.data.id}`, { type: 'appStoreReviewDetails', id: cur.data.id, attributes: detail });
  else await api('POST', '/v1/appStoreReviewDetails', { type: 'appStoreReviewDetails', attributes: detail, relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: version.id } } } });
  console.log('App Review contact details and notes saved');
} catch (e) {
  console.log(`App Review details FAILED ${e.message}`);
  process.exitCode = 1;
}
