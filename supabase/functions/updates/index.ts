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

const SAFE_PATH = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;

async function upload(req: Request) {
  if (!(await authorized(req))) return new Response('forbidden', { status: 403 });
  const path = new URL(req.url).searchParams.get('path') ?? '';
  if (!SAFE_PATH.test(path) || path.includes('..')) return new Response('bad path', { status: 400 });
  const body = new Uint8Array(await req.arrayBuffer());
  const { error } = await admin.storage.from(BUCKET).upload(path, body, {
    upsert: true,
    contentType: req.headers.get('content-type') ?? 'application/octet-stream',
    cacheControl: path.endsWith('latest.json') ? '0' : '31536000',
  });
  if (error) return new Response(error.message, { status: 500 });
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
