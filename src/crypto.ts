import { gcm } from '@noble/ciphers/aes.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

/**
 * Criptografia de dados sensíveis (CPF/CNPJ e chaves Pix) com AES-256-GCM.
 * - Chave de 256 bits aleatória por usuário, guardada no SecureStore (Android Keystore).
 * - Nonce de 96 bits aleatório por valor; GCM garante confidencialidade e integridade.
 * - O id do usuário entra como dado associado (AAD): um valor copiado de outra conta não decifra.
 * Formato salvo: "enc:v1:<nonce hex>:<ciphertext+tag hex>".
 */
const PREFIX = 'enc:v1:';
let cached: { userId: string; key: Uint8Array } | null = null;

const keyName = (userId: string) => `kmmpay_dek_${userId.replace(/[^A-Za-z0-9]/g, '')}`;

async function getKey(userId: string): Promise<Uint8Array> {
  if (cached?.userId === userId) return cached.key;
  let hex = await SecureStore.getItemAsync(keyName(userId));
  if (!hex) {
    hex = bytesToHex(Crypto.getRandomBytes(32));
    await SecureStore.setItemAsync(keyName(userId), hex);
  }
  cached = { userId, key: hexToBytes(hex) };
  return cached.key;
}

export const isEncrypted = (v: unknown): v is string => typeof v === 'string' && v.startsWith(PREFIX);

export async function encrypt(userId: string, plain: string): Promise<string> {
  const key = await getKey(userId);
  const nonce = Crypto.getRandomBytes(12);
  const ct = gcm(key, nonce, utf8ToBytes(userId)).encrypt(utf8ToBytes(plain));
  return `${PREFIX}${bytesToHex(nonce)}:${bytesToHex(ct)}`;
}

export async function decrypt(userId: string, value: string): Promise<string> {
  if (!isEncrypted(value)) throw new Error('Valor não criptografado');
  const [nonceHex, ctHex] = value.slice(PREFIX.length).split(':');
  const key = await getKey(userId);
  const pt = gcm(key, hexToBytes(nonceHex), utf8ToBytes(userId)).decrypt(hexToBytes(ctHex));
  return new TextDecoder().decode(pt);
}

/** Apaga a chave do usuário: os dados cifrados ficam ilegíveis (descarte seguro). */
export async function destroyKey(userId: string) {
  await SecureStore.deleteItemAsync(keyName(userId));
  if (cached?.userId === userId) cached = null;
}

/* ---------- Banco local inteiro cifrado ----------
 * Lançamentos, categorias e ajustes são gravados no AsyncStorage já cifrados com a mesma chave.
 * O nome do registro entra no dado associado: trocar o conteúdo de um registro por outro falha. */
export async function sealJSON(userId: string, slot: string, data: unknown): Promise<string> {
  const key = await getKey(userId);
  const nonce = Crypto.getRandomBytes(12);
  const ct = gcm(key, nonce, utf8ToBytes(`${userId}|${slot}`)).encrypt(utf8ToBytes(JSON.stringify(data)));
  return `${PREFIX}${bytesToHex(nonce)}:${bytesToHex(ct)}`;
}

/** Lê um registro. Dados antigos em texto puro são aceitos uma vez e regravados cifrados. */
export async function openJSON(userId: string, slot: string, raw: string | null): Promise<string | null> {
  if (raw == null) return null;
  if (!isEncrypted(raw)) return raw; // legado: o app regrava cifrado em seguida
  const [nonceHex, ctHex] = raw.slice(PREFIX.length).split(':');
  const key = await getKey(userId);
  const pt = gcm(key, hexToBytes(nonceHex), utf8ToBytes(`${userId}|${slot}`)).decrypt(hexToBytes(ctHex));
  return new TextDecoder().decode(pt);
}
