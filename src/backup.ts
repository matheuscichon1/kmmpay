import AsyncStorage from '@react-native-async-storage/async-storage';
import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import * as Crypto from 'expo-crypto';
import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import { exportKeyHex, hasLocalKey, importKeyHex, openBytes, sealBytes, sealJSON } from './crypto';
import { supabase } from './supabase';

/**
 * Backup na nuvem cifrado de ponta a ponta.
 * - Um único arquivo por usuário (lançamentos + categorias + ajustes), compactado (gzip) e cifrado
 *   com AES-256-GCM pela chave do usuário. Cada backup substitui o anterior: ocupa poucos KB.
 * - A chave só sai do celular "embrulhada" (cifrada) pela senha e por um código de recuperação,
 *   ambos derivados com PBKDF2. O servidor nunca vê a chave nem os dados em claro.
 */
const BUCKET = 'backups';
const KDF_ITER = 100_000;
const path = (uid: string) => `${uid}/backup.bin`;
const LAST_KEY = (uid: string) => `@kmmpay/${uid}/lastBackup`;

/* ---------- Embrulho da chave ---------- */
async function wrap(userId: string, secret: string, keyHex: string) {
  const salt = Crypto.getRandomBytes(16);
  const k = await pbkdf2Async(sha256, secret, salt, { c: KDF_ITER, dkLen: 32, asyncTick: 20 });
  const nonce = Crypto.getRandomBytes(12);
  const ct = gcm(k, nonce, utf8ToBytes(userId)).encrypt(utf8ToBytes(keyHex));
  return `w1:${bytesToHex(salt)}:${bytesToHex(nonce)}:${bytesToHex(ct)}`;
}
async function unwrap(userId: string, secret: string, wrapped: string): Promise<string> {
  const [v, s, n, c] = wrapped.split(':');
  if (v !== 'w1') throw new Error('formato');
  const k = await pbkdf2Async(sha256, secret, hexToBytes(s), { c: KDF_ITER, dkLen: 32, asyncTick: 20 });
  return new TextDecoder().decode(gcm(k, hexToBytes(n), utf8ToBytes(userId)).decrypt(hexToBytes(c)));
}

/** Código de recuperação: 20 caracteres (≈100 bits), em 5 grupos. */
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newRecoveryCode() {
  const b = Crypto.getRandomBytes(20);
  const s = [...b].map((x) => ALPHA[x % 32]).join('');
  return s.match(/.{4}/g)!.join('-');
}
export const normalizeCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '');

/* ---------- Senha usada no login: guardada só na memória por 2 min, para restaurar ---------- */
let pending: { pw: string; at: number } | null = null;
export const rememberLoginPassword = (pw: string) => (pending = { pw, at: Date.now() });
export function peekLoginPassword() {
  return pending && Date.now() - pending.at < 120_000 ? pending.pw : null;
}
export const forgetLoginPassword = () => (pending = null);

/* ---------- Estado ---------- */
async function keyRow(userId: string) {
  const { data, error } = await supabase.from('key_backups').select('wrapped_pw, wrapped_rc').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data as { wrapped_pw: string; wrapped_rc: string } | null;
}
let enabledCache: Record<string, boolean> = {};
export async function isBackupEnabled(userId: string) {
  if (enabledCache[userId] !== undefined) return enabledCache[userId];
  try {
    enabledCache[userId] = !!(await keyRow(userId));
  } catch {
    return false;
  }
  return enabledCache[userId];
}
export const lastBackupAt = async (userId: string) => Number(await AsyncStorage.getItem(LAST_KEY(userId))) || 0;

/** Celular novo (sem chave local) e existe backup na nuvem? */
export async function needsRestore(userId: string) {
  if (await hasLocalKey(userId)) return false;
  try {
    return !!(await keyRow(userId));
  } catch {
    return false;
  }
}

/** Ativa o backup: confirma a senha, cria o código de recuperação e embrulha a chave. */
export async function enableBackup(userId: string, email: string, password: string): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const re = await supabase.auth.signInWithPassword({ email, password });
  if (re.error) return { ok: false, error: 'Senha incorreta.' };
  const code = newRecoveryCode();
  const keyHex = await exportKeyHex(userId);
  const row = { user_id: userId, wrapped_pw: await wrap(userId, password, keyHex), wrapped_rc: await wrap(userId, normalizeCode(code), keyHex), updated_at: new Date().toISOString() };
  const { error } = await supabase.from('key_backups').upsert(row);
  if (error) return { ok: false, error: 'Não foi possível ativar o backup. Verifique a internet.' };
  enabledCache[userId] = true;
  return { ok: true, code };
}

/** Troca de senha: reembrulha a chave com a nova senha (o código continua valendo). */
export async function rewrapWithPassword(userId: string, newPassword: string) {
  if (!(await hasLocalKey(userId))) return;
  const row = await keyRow(userId).catch(() => null);
  if (!row) return;
  const wrapped_pw = await wrap(userId, newPassword, await exportKeyHex(userId));
  await supabase.from('key_backups').update({ wrapped_pw, updated_at: new Date().toISOString() }).eq('user_id', userId);
}

/* ---------- Envio ---------- */
export interface BackupData { transactions: unknown; categories: unknown; settings: unknown }
export async function uploadBackup(userId: string, data: BackupData) {
  if (!(await isBackupEnabled(userId))) return false;
  const packed = gzipSync(strToU8(JSON.stringify({ v: 1, at: new Date().toISOString(), ...data })), { level: 9 });
  const blob = await sealBytes(userId, 'backup', packed);
  const { error } = await supabase.storage.from(BUCKET).upload(path(userId), blob, { upsert: true, contentType: 'application/octet-stream' });
  if (error) return false;
  await AsyncStorage.setItem(LAST_KEY(userId), String(Date.now()));
  return true;
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Agenda um backup 20 s depois da última alteração (várias alterações = um envio só). */
export function scheduleBackup(userId: string, get: () => BackupData) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; uploadBackup(userId, get()).catch(() => {}); }, 20_000);
}

/* ---------- Restauração ---------- */
async function restoreWithKeyHex(userId: string, keyHex: string) {
  await importKeyHex(userId, keyHex);
  const { data, error } = await supabase.storage.from(BUCKET).download(path(userId));
  if (error || !data) return true; // só a chave existia: nada para restaurar
  const blob = new Uint8Array(await data.arrayBuffer());
  const json = JSON.parse(strFromU8(gunzipSync(await openBytes(userId, 'backup', blob)))) as BackupData;
  await Promise.all([
    AsyncStorage.setItem(`@kmmpay/${userId}/transactions`, await sealJSON(userId, 'transactions', json.transactions ?? [])),
    AsyncStorage.setItem(`@kmmpay/${userId}/categories`, await sealJSON(userId, 'categories', json.categories ?? null)),
    AsyncStorage.setItem(`@kmmpay/${userId}/settings`, await sealJSON(userId, 'settings', json.settings ?? {})),
  ]);
  return true;
}

/** Tenta com a senha digitada no login. */
export async function restoreWithLoginPassword(userId: string) {
  const pw = peekLoginPassword();
  if (!pw) return false;
  const row = await keyRow(userId);
  if (!row) return false;
  try {
    return await restoreWithKeyHex(userId, await unwrap(userId, pw, row.wrapped_pw));
  } catch {
    return false;
  }
}
export async function restoreWithCode(userId: string, code: string, newPassword?: string) {
  const row = await keyRow(userId);
  if (!row) return false;
  let keyHex: string;
  try {
    keyHex = await unwrap(userId, normalizeCode(code), row.wrapped_rc);
  } catch {
    return false;
  }
  await restoreWithKeyHex(userId, keyHex);
  if (newPassword) await rewrapWithPassword(userId, newPassword);
  return true;
}

/** Começar do zero: apaga o backup antigo e desliga o backup (pode reativar depois). */
export async function discardCloudBackup(userId: string) {
  await supabase.storage.from(BUCKET).remove([path(userId)]).catch(() => {});
  await supabase.from('key_backups').delete().eq('user_id', userId);
  enabledCache[userId] = false;
}
export const deleteCloudBackup = discardCloudBackup;
