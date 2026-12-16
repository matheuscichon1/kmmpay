import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const vault = new Map<string, string>(); // SecureStore do celular
const disk = new Map<string, string>(); // AsyncStorage do celular
const server = { rows: new Map<string, any>(), files: new Map<string, Uint8Array>() };
let pwOnServer = 'Senha#Forte1';

mock.module('expo-crypto', { namedExports: { getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)) } });
mock.module('expo-secure-store', { namedExports: {
  getItemAsync: async (k: string) => vault.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void vault.set(k, v),
  deleteItemAsync: async (k: string) => void vault.delete(k),
} });
mock.module('@react-native-async-storage/async-storage', { defaultExport: {
  getItem: async (k: string) => disk.get(k) ?? null,
  setItem: async (k: string, v: string) => void disk.set(k, v),
} });
const q = (table: string) => {
  let filter = '';
  const api: any = {
    select: () => api, eq: (_c: string, v: string) => { filter = v; return api; },
    maybeSingle: async () => ({ data: server.rows.get(filter) ?? null, error: null }),
    upsert: async (r: any) => { server.rows.set(r.user_id, r); return { error: null }; },
    update: (r: any) => ({ eq: async (_c: string, v: string) => { server.rows.set(v, { ...server.rows.get(v), ...r }); return { error: null }; } }),
    delete: () => ({ eq: async (_c: string, v: string) => { server.rows.delete(v); return { error: null }; } }),
  };
  return api;
};
mock.module(pathToFileURL(resolve('src/supabase.ts')).href, { namedExports: { supabase: {
  auth: { signInWithPassword: async ({ password }: any) => ({ error: password === pwOnServer ? null : { message: 'invalid' } }) },
  from: q,
  storage: { from: () => ({
    upload: async (p: string, b: Uint8Array) => { server.files.set(p, b); return { error: null }; },
    download: async (p: string) => { const b = server.files.get(p); return b ? { data: { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }, error: null } : { data: null, error: {} }; },
    remove: async (ps: string[]) => { ps.forEach((p) => server.files.delete(p)); return { error: null }; },
  }) },
} } });

test('backup cifrado: ativar, celular novo com senha, troca de senha com código, servidor sem texto puro', async () => {
  const b = await import('../src/backup.ts');
  const c = await import('../src/crypto.ts');
  const uid = 'user-1';
  const data = { transactions: [{ description: 'Venda balcão', amount: 320 }], categories: [{ name: 'Vendas' }], settings: { hour: 9 } };

  const en = await b.enableBackup(uid, 'a@b.com', pwOnServer);
  assert.ok(en.ok);
  const code = (en as any).code as string;
  assert.match(code, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){4}$/);
  assert.ok(await b.uploadBackup(uid, data));

  // servidor só tem dados ilegíveis
  const file = server.files.get(`${uid}/backup.bin`)!;
  assert.ok(file.length < 400, `arquivo pequeno: ${file.length} bytes`);
  assert.ok(!Buffer.from(file).toString('latin1').includes('Venda'));
  const row = server.rows.get(uid);
  const keyHex = vault.get(`kmmpay_dek_user1`)!;
  assert.ok(!JSON.stringify(row).includes(keyHex));

  // celular novo: sem chave e sem dados locais; entra com a senha
  vault.clear(); disk.clear();
  assert.equal(await b.needsRestore(uid), true);
  b.rememberLoginPassword(pwOnServer);
  assert.equal(await b.restoreWithLoginPassword(uid), true);
  const restored = JSON.parse((await c.openJSON(uid, 'transactions', disk.get(`@kmmpay/${uid}/transactions`)!))!);
  assert.deepEqual(restored, data.transactions);

  // senha trocada por "esqueci a senha" e outro celular: senha nova não abre, código abre
  vault.clear(); disk.clear();
  pwOnServer = 'Nova#Senha22';
  b.rememberLoginPassword(pwOnServer);
  assert.equal(await b.restoreWithLoginPassword(uid), false);
  assert.equal(await b.restoreWithCode(uid, 'AAAA-BBBB-CCCC-DDDD-EEEE'), false);
  assert.equal(await b.restoreWithCode(uid, code.toLowerCase(), pwOnServer), true);
  // depois disso a senha nova passa a abrir em um terceiro celular
  vault.clear(); disk.clear();
  b.rememberLoginPassword(pwOnServer);
  assert.equal(await b.restoreWithLoginPassword(uid), true);

  // começar do zero apaga tudo no servidor
  await b.discardCloudBackup(uid);
  assert.equal(server.files.size + server.rows.size, 0);
});
