import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

const vault = new Map<string, string>();
mock.module('expo-crypto', { namedExports: { getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)) } });
mock.module('expo-secure-store', {
  namedExports: {
    getItemAsync: async (k: string) => vault.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void vault.set(k, v),
    deleteItemAsync: async (k: string) => void vault.delete(k),
  },
});

test('banco local cifrado: sem texto puro, sem troca entre registros e contas, adulteração detectada', async () => {
  const { sealJSON, openJSON, destroyKey } = await import('../src/crypto.ts');
  const data = [{ description: 'Aluguel loja', amount: 1500, documentEnc: 'x' }];
  const blob = await sealJSON('user-a', 'transactions', data);
  assert.ok(blob.startsWith('enc:v1:'));
  assert.ok(!blob.includes('Aluguel') && !blob.includes('1500'));
  assert.deepEqual(JSON.parse((await openJSON('user-a', 'transactions', blob))!), data);
  await assert.rejects(openJSON('user-a', 'settings', blob)); // registro trocado
  await assert.rejects(openJSON('user-b', 'transactions', blob)); // outra conta
  const bad = blob.slice(0, -2) + (blob.endsWith('0') ? '1' : '0');
  await assert.rejects(openJSON('user-a', 'transactions', bad)); // adulterado
  assert.equal(await openJSON('user-a', 'transactions', '[{"legado":1}]'), '[{"legado":1}]'); // migração
  await destroyKey('user-a');
  await assert.rejects(openJSON('user-a', 'transactions', blob)); // chave destruída
});

test('reinício por troca de tema: só pula o PIN se estava desbloqueado, uma vez, por 15 s', async () => {
  const sec = await import('../src/themeReload.ts');
  sec.setUnlockedNow(false);
  await sec.markThemeReload();
  assert.equal(await sec.consumeThemeReload(), false); // bloqueado: não marca
  sec.setUnlockedNow(true);
  await sec.markThemeReload();
  assert.equal(await sec.consumeThemeReload(), true);
  assert.equal(await sec.consumeThemeReload(), false); // vale uma vez só
});
