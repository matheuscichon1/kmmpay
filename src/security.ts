import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { isEncrypted } from './crypto';
import { MAX_CATEGORY_NAME, Transaction } from './types';

const PIN_KEY = 'kmmpay_pin_hash';
const SALT_KEY = 'kmmpay_pin_salt';
const ATTEMPTS_KEY = 'kmmpay_pin_attempts';
export const CONSENT_KEY = '@kmmpay/consent';
export const CONSENT_VERSION = '1.3'; // alterar exige novo aceite

export const MAX_AMOUNT = 999_999_999.99;
export const MAX_DESC = 80;
export const MAX_ATTEMPTS = 5;
export const LOCKOUT_MS = 5 * 60 * 1000;

/* ---------- Consentimento LGPD ---------- */
export interface Consent {
  version: string;
  acceptedAt: string;
}
export async function getConsent(): Promise<Consent | null> {
  const raw = await AsyncStorage.getItem(CONSENT_KEY);
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as Consent;
    return c.version === CONSENT_VERSION ? c : null; // nova versão exige novo aceite
  } catch {
    return null;
  }
}
export async function saveConsent(): Promise<Consent> {
  const c = { version: CONSENT_VERSION, acceptedAt: new Date().toISOString() };
  await AsyncStorage.setItem(CONSENT_KEY, JSON.stringify(c));
  return c;
}

/* ---------- Segredo de acesso: PIN ou padrão (PBKDF2-SHA256 + salt no Keystore do Android) ---------- */
export type LockKind = 'pin' | 'pattern';
const KIND_KEY = 'kmmpay_lock_kind';
const legacyHash = (v: string, salt: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${v}`);
const KDF_ITER = 60_000; // lento de propósito: dificulta testar todos os PINs se o cofre vazar
async function slowHash(v: string, salt: string) {
  const out = await pbkdf2Async(sha256, v, salt, { c: KDF_ITER, dkLen: 32, asyncTick: 20 });
  return `v2:${bytesToHex(out)}`;
}

export const isValidPin = (pin: string) => /^\d{6}$/.test(pin) && !/^(\d)\1+$/.test(pin) && !'0123456789'.includes(pin) && !'9876543210'.includes(pin);
/** Padrão: pontos 0-8 sem repetição, mínimo 5 pontos. */
export const isValidPattern = (p: number[]) => p.length >= 5 && new Set(p).size === p.length && p.every((n) => n >= 0 && n <= 8);
export const patternToString = (p: number[]) => p.join('-');

export async function getLockKind(): Promise<LockKind | null> {
  if (!(await SecureStore.getItemAsync(PIN_KEY))) return null;
  return ((await SecureStore.getItemAsync(KIND_KEY)) as LockKind) ?? 'pin';
}
export const hasPin = async () => !!(await getLockKind());

export async function setSecret(kind: LockKind, value: string) {
  const salt = Crypto.randomUUID();
  await SecureStore.setItemAsync(SALT_KEY, salt);
  await SecureStore.setItemAsync(PIN_KEY, await slowHash(value, salt));
  await SecureStore.setItemAsync(KIND_KEY, kind);
  await SecureStore.deleteItemAsync(ATTEMPTS_KEY);
}
export async function removePin() {
  await Promise.all([PIN_KEY, SALT_KEY, ATTEMPTS_KEY, KIND_KEY].map((k) => SecureStore.deleteItemAsync(k)));
}

interface Attempts { count: number; strikes: number; lockedUntil: number; lastFail: number }
async function getAttempts(): Promise<Attempts> {
  try {
    const a = JSON.parse((await SecureStore.getItemAsync(ATTEMPTS_KEY)) ?? '{}');
    return { count: a.count | 0, strikes: a.strikes | 0, lockedUntil: +a.lockedUntil || 0, lastFail: +a.lastFail || 0 };
  } catch {
    return { count: 0, strikes: 3, lockedUntil: 0, lastFail: 0 }; // registro adulterado: trata como suspeito
  }
}

/** Após tantos bloqueios seguidos, o PIN/padrão é apagado e só entra com e-mail e senha. */
export const MAX_STRIKES = 3;

/**
 * Confere PIN/padrão. A cada 5 erros, bloqueia por 5, 20 e 80 min (dobra a espera);
 * no 3º bloqueio exige e-mail e senha. Relógio atrasado de propósito não encurta a espera.
 */
export async function verifySecret(value: string): Promise<{ ok: boolean; lockedMs: number; remaining: number; mustUsePassword?: boolean }> {
  const a = await getAttempts();
  const now = Date.now();
  if (a.strikes >= MAX_STRIKES) return { ok: false, lockedMs: 0, remaining: 0, mustUsePassword: true };
  if (now < a.lastFail) a.lockedUntil = Math.max(a.lockedUntil, a.lastFail + LOCKOUT_MS); // relógio voltou
  if (a.lockedUntil > now) return { ok: false, lockedMs: a.lockedUntil - now, remaining: 0 };
  const [stored, salt] = await Promise.all([SecureStore.getItemAsync(PIN_KEY), SecureStore.getItemAsync(SALT_KEY)]);
  let ok = false;
  if (stored && salt) {
    if (stored.startsWith('v2:')) ok = (await slowHash(value, salt)) === stored;
    else if ((await legacyHash(value, salt)) === stored) {
      ok = true;
      await SecureStore.setItemAsync(PIN_KEY, await slowHash(value, salt)); // migra para o hash lento
    }
  }
  if (ok) {
    await SecureStore.deleteItemAsync(ATTEMPTS_KEY);
    return { ok: true, lockedMs: 0, remaining: MAX_ATTEMPTS };
  }
  const count = a.count + 1;
  let next: Attempts = { ...a, count, lastFail: Math.max(now, a.lastFail) };
  let lockedMs = 0;
  if (count >= MAX_ATTEMPTS) {
    const strikes = a.strikes + 1;
    lockedMs = LOCKOUT_MS * 4 ** (strikes - 1);
    next = { count: 0, strikes, lockedUntil: now + lockedMs, lastFail: next.lastFail };
  }
  await SecureStore.setItemAsync(ATTEMPTS_KEY, JSON.stringify(next));
  if (next.strikes >= MAX_STRIKES) return { ok: false, lockedMs: 0, remaining: 0, mustUsePassword: true };
  return { ok: false, lockedMs, remaining: MAX_ATTEMPTS - count };
}

/* ---------- Biometria: rosto e digital ---------- */
export async function biometricTypes(): Promise<{ face: boolean; finger: boolean }> {
  const hw = await LocalAuthentication.hasHardwareAsync();
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  if (!hw || !enrolled) return { face: false, finger: false };
  const t = await LocalAuthentication.supportedAuthenticationTypesAsync();
  return {
    face: t.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION),
    finger: t.includes(LocalAuthentication.AuthenticationType.FINGERPRINT),
  };
}
export async function biometricAvailable() {
  const t = await biometricTypes();
  return t.face || t.finger;
}
export function biometricLabel(t: { face: boolean; finger: boolean }) {
  return t.face && t.finger ? 'rosto ou digital' : t.face ? 'reconhecimento facial' : 'digital';
}
export async function authenticateBiometric() {
  const r = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Desbloquear KMM Pay',
    promptSubtitle: 'Use seu rosto ou digital',
    cancelLabel: 'Usar PIN ou padrão',
    disableDeviceFallback: true,
    biometricsSecurityLevel: 'weak', // permite reconhecimento facial (classe 2) em aparelhos Android
  });
  return r.success;
}

/* ---------- Validação / saneamento de dados ---------- */
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export function isValidISODate(s: string) {
  if (!ISO.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return y >= 2000 && y <= 2100 && dt.getMonth() === m - 1 && dt.getDate() === d;
}

/** Remove caracteres de controle e limita tamanho. */
export const sanitizeText = (s: string, max = MAX_DESC) => s.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, max);

export function validateTx(t: any): t is Transaction {
  return (
    t && typeof t === 'object' &&
    typeof t.id === 'string' &&
    (t.type === 'receita' || t.type === 'despesa') &&
    typeof t.description === 'string' && t.description.length > 0 && t.description.length <= MAX_DESC &&
    typeof t.amount === 'number' && isFinite(t.amount) && t.amount > 0 && t.amount <= MAX_AMOUNT &&
    typeof t.category === 'string' && t.category.trim().length > 0 && t.category.length <= MAX_CATEGORY_NAME &&
    typeof t.dueDate === 'string' && isValidISODate(t.dueDate) &&
    typeof t.paid === 'boolean' &&
    Array.isArray(t.notificationIds) &&
    (t.counterparty === undefined || (typeof t.counterparty === 'string' && t.counterparty.length <= MAX_DESC)) &&
    // CPF/CNPJ e Pix só são aceitos cifrados
    (t.documentEnc === undefined || isEncrypted(t.documentEnc)) &&
    (t.pixKeyEnc === undefined || isEncrypted(t.pixKeyEnc)) &&
    (t.pixKeyType === undefined || ['cpf', 'cnpj', 'email', 'telefone', 'aleatoria'].includes(t.pixKeyType)) &&
    (t.paidDate === undefined || (typeof t.paidDate === 'string' && isValidISODate(t.paidDate))) &&
    (t.seriesId === undefined || (typeof t.seriesId === 'string' && t.seriesId.length <= 64)) &&
    (t.seriesIndex === undefined || Number.isInteger(t.seriesIndex)) &&
    (t.seriesTotal === undefined || Number.isInteger(t.seriesTotal)) &&
    (t.paymentMethod === undefined || ['pix', 'boleto', 'cartao', 'dinheiro', 'transferencia'].includes(t.paymentMethod)) &&
    (t.attachments === undefined || (Array.isArray(t.attachments) && t.attachments.length <= 20 && t.attachments.every((a: unknown) => typeof a === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(a))))
  );
}

/** Lê os lançamentos salvos descartando registros corrompidos ou adulterados. */
export function parseStoredTransactions(raw: string | null): Transaction[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter(validateTx) : [];
  } catch {
    return [];
  }
}

