// Publica um APK no atualizador do app: node scripts/publish-apk.mjs caminho.apk "notas"
// Requer KMM_OTA_TOKEN. Lê versionCode/versionName do app.json.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [apkPath, notes = ''] = process.argv.slice(2);
const token = process.env.KMM_OTA_TOKEN;
if (!apkPath || !token) { console.error('uso: KMM_OTA_TOKEN=... node scripts/publish-apk.mjs app.apk "notas"'); process.exit(1); }
const env = Object.fromEntries(readFileSync('.env', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const base = env.EXPO_PUBLIC_SUPABASE_URL;
const fn = `${base}/functions/v1/updates`;
const { expo } = JSON.parse(readFileSync('app.json', 'utf8'));
const versionCode = expo.android.versionCode;
const bytes = readFileSync(apkPath);
const file = `kmmpay-${versionCode}.apk`;

let r = await fetch(`${fn}?path=apk/${file}&signed=1`, { method: 'POST', headers: { 'x-publish-token': token } });
if (!r.ok) throw new Error(`assinatura: ${r.status} ${await r.text()}`);
const { signedUrl } = await r.json();
const url = signedUrl.startsWith('http') ? signedUrl : `${base}/storage/v1${signedUrl}`;
r = await fetch(url, { method: 'PUT', headers: { 'content-type': 'application/vnd.android.package-archive', 'x-upsert': 'true' }, body: bytes });
if (!r.ok) throw new Error(`envio do APK: ${r.status} ${await r.text()}`);

const manifest = { versionCode, versionName: expo.version, file, md5: createHash('md5').update(bytes).digest('hex'), size: bytes.length, notes };
r = await fetch(`${fn}?path=apk/latest.json`, { method: 'POST', headers: { 'x-publish-token': token, 'content-type': 'application/json' }, body: JSON.stringify(manifest) });
if (!r.ok) throw new Error(`manifesto: ${r.status} ${await r.text()}`);
console.log(`APK ${expo.version} (${versionCode}) publicado no atualizador. md5 ${manifest.md5}`);
