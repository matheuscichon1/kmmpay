#!/usr/bin/env node
// Publica uma atualização pelo ar (sem novo APK) no servidor do Supabase.
// Uso:
//   KMM_OTA_TOKEN=<token> KMM_OTA_KEY=<caminho/ota-private-key.pem> node scripts/publish-update.mjs "mensagem"
// Só vale para mudanças em JavaScript/TypeScript, telas e imagens. Mudou módulo nativo,
// permissão ou app.json (android)? Gere APK novo e suba o runtimeVersion.
import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const runtime = app.runtimeVersion;
const endpoint = app.updates.url;
const token = process.env.KMM_OTA_TOKEN;
const keyPath = process.env.KMM_OTA_KEY;
if (!token || !keyPath) throw new Error('Defina KMM_OTA_TOKEN e KMM_OTA_KEY.');
if (typeof runtime !== 'string') throw new Error('runtimeVersion precisa ser um texto fixo no app.json.');
const privateKey = fs.readFileSync(keyPath, 'utf8');
const storage = endpoint.replace('/functions/v1/updates', '/storage/v1/object/public/updates');

const out = path.join(root, 'dist-ota');
fs.rmSync(out, { recursive: true, force: true });
console.log('Gerando o pacote…');
execSync(`npx expo export --platform android --output-dir ${out}`, { cwd: root, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production' } });

const meta = JSON.parse(fs.readFileSync(path.join(out, 'metadata.json'), 'utf8')).fileMetadata.android;
const id = crypto.randomUUID();
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', ttf: 'font/ttf', otf: 'font/otf', json: 'application/json' };

async function put(rel, buf, type) {
  const res = await fetch(`${endpoint}?path=${encodeURIComponent(rel)}`, {
    method: 'POST', body: buf, headers: { 'x-publish-token': token, 'content-type': type },
  });
  if (!res.ok) throw new Error(`Falha ao enviar ${rel}: ${res.status} ${await res.text()}`);
}

async function asset(file, ext, type) {
  const buf = fs.readFileSync(path.join(out, file));
  const key = crypto.createHash('md5').update(buf).digest('hex');
  const rel = `${runtime}/${id}/${key}${ext ? '.' + ext : ''}`;
  await put(rel, buf, type);
  return { hash: crypto.createHash('sha256').update(buf).digest('base64url'), key, contentType: type, ...(ext ? { fileExtension: '.' + ext } : {}), url: `${storage}/${rel}` };
}

console.log('Enviando arquivos…');
const launchAsset = await asset(meta.bundle, '', 'application/javascript');
const assets = [];
for (const a of meta.assets) assets.push(await asset(a.path, a.ext, TYPES[a.ext] ?? 'application/octet-stream'));

const expoClient = JSON.parse(execSync('npx expo config --type public --json', { cwd: root, env: { ...process.env, EXPO_OFFLINE: '1' } }).toString());
const manifest = JSON.stringify({
  id, createdAt: new Date().toISOString(), runtimeVersion: runtime, launchAsset, assets,
  metadata: { message: process.argv[2] ?? '' }, extra: { expoClient },
});
const signature = crypto.sign('sha256', Buffer.from(manifest), privateKey).toString('base64');
await put(`${runtime}/${id}/manifest.json`, Buffer.from(JSON.stringify({ manifest, signature })), 'application/json');
await put(`${runtime}/latest.json`, Buffer.from(JSON.stringify({ manifest, signature })), 'application/json');
console.log(`Atualização ${id} publicada para o runtime ${runtime}. Os celulares baixam na próxima abertura do app.`);
