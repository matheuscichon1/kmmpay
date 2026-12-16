// Servidor de atualizações pelo ar (protocolo expo-updates v1).
// GET  /updates           -> manifesto da última atualização do runtime pedido
// POST /updates?path=...  -> envio de arquivo (exige x-publish-token)
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const BUCKET = 'updates';

async function sha256Hex(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function authorized(req: Request) {
  const token = req.headers.get('x-publish-token');
  if (!token || token.length < 32) return false;
  const { data } = await admin.from('ota_publish_tokens').select('token_hash').eq('token_hash', await sha256Hex(token)).maybeSingle();
  return !!data;
}

const ALLOWED_TYPES = ['application/json', 'application/javascript', 'image/png', 'image/webp', 'image/jpeg', 'font/ttf', 'application/octet-stream'];
const SAFE_PATH = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;

async function upload(req: Request) {
  if (!(await authorized(req))) return new Response('forbidden', { status: 403 });
  const path = new URL(req.url).searchParams.get('path') ?? '';
  if (!SAFE_PATH.test(path) || path.includes('..')) return new Response('bad path', { status: 400 });
  // APK (grande demais para a função): devolve uma URL de envio assinada, de uso único
  if (new URL(req.url).searchParams.get('signed') === '1') {
    if (!/^apk\/kmmpay-[0-9]+\.apk$/.test(path)) return new Response('bad path', { status: 400 });
    const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path, { upsert: true });
    if (error || !data) return new Response('sign failed', { status: 500 });
    return Response.json({ signedUrl: data.signedUrl });
  }
  const body = new Uint8Array(await req.arrayBuffer());
  if (body.length > 20 * 1024 * 1024) return new Response('too large', { status: 413 });
  const type = req.headers.get('content-type') ?? '';
  const contentType = ALLOWED_TYPES.includes(type) ? type : 'application/octet-stream';
  // Anti-rollback: não aceita um manifesto mais antigo que o publicado
  if (path === 'apk/latest.json') {
    try {
      const next = JSON.parse(new TextDecoder().decode(body));
      if (!Number.isInteger(next.versionCode) || !/^kmmpay-[0-9]+\.apk$/.test(next.file) || !/^[0-9a-f]{32}$/.test(next.md5)) throw 0;
      const cur = await admin.storage.from(BUCKET).download(path);
      if (cur.data && !(next.versionCode > JSON.parse(await cur.data.text()).versionCode)) return new Response('stale manifest', { status: 409 });
    } catch {
      return new Response('bad manifest', { status: 400 });
    }
  } else if (path.endsWith('latest.json')) {
    try {
      const next = JSON.parse(new TextDecoder().decode(body));
      const cur = await admin.storage.from(BUCKET).download(path);
      if (cur.data) {
        const prev = JSON.parse(await cur.data.text());
        const at = (m: { manifest?: string }) => Date.parse(JSON.parse(m.manifest ?? '{}').createdAt);
        if (!(at(next) > at(prev))) return new Response('stale manifest', { status: 409 });
      }
    } catch {
      return new Response('bad manifest', { status: 400 });
    }
  }
  const { error } = await admin.storage.from(BUCKET).upload(path, body, {
    upsert: true,
    contentType,
    cacheControl: path.endsWith('latest.json') ? '0' : '31536000',
  });
  if (error) {
    console.error('upload', error.message);
    return new Response('upload failed', { status: 500 });
  }
  return new Response('ok');
}

async function manifest(req: Request) {
  const url = new URL(req.url);
  const runtime = req.headers.get('expo-runtime-version') ?? url.searchParams.get('runtime-version');
  const platform = req.headers.get('expo-platform') ?? url.searchParams.get('platform');
  if (!runtime || platform !== 'android' || !SAFE_PATH.test(runtime)) return new Response('bad request', { status: 400 });

  const { data, error } = await admin.storage.from(BUCKET).download(`${runtime}/latest.json`);
  if (error || !data) return new Response(null, { status: 204, headers: { 'expo-protocol-version': '1', 'expo-sfv-version': '0' } });
  const { manifest, signature } = JSON.parse(await data.text()) as { manifest: string; signature: string };

  const boundary = 'kmmpay-' + crypto.randomUUID();
  const parts = [
    `--${boundary}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Disposition: form-data; name="manifest"\r\n` +
      (signature ? `expo-signature: sig="${signature}", keyid="main"\r\n` : '') + `\r\n${manifest}\r\n`,
    `--${boundary}\r\nContent-Type: application/json\r\nContent-Disposition: form-data; name="extensions"\r\n\r\n{"assetRequestHeaders":{}}\r\n`,
    `--${boundary}--\r\n`,
  ];
  return new Response(parts.join(''), {
    headers: {
      'content-type': `multipart/mixed; boundary=${boundary}`,
      'expo-protocol-version': '1',
      'expo-sfv-version': '0',
      'cache-control': 'private, max-age=0',
    },
  });
}

Deno.serve((req) => {
  if (req.method === 'GET') return manifest(req);
  if (req.method === 'POST') return upload(req);
  return new Response('method not allowed', { status: 405 });
});
