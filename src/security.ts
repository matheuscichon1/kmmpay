import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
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

/* ---------- Segredo de acesso: PIN ou padrão (hash SHA-256 + salt no Keystore do Android) ---------- */
export type LockKind = 'pin' | 'pattern';
const KIND_KEY = 'kmmpay_lock_kind';
const hash = (v: string, salt: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${v}`);

export const isValidPin = (pin: string) => /^\d{6}$/.test(pin) && !/^(\d)\1+$/.test(pin) && !'0123456789'.includes(pin) && !'9876543210'.includes(pin);
/** Padrão: pontos 0-8 sem repetição, mínimo 4 pontos. */
export const isValidPattern = (p: number[]) => p.length >= 4 && new Set(p).size === p.length && p.every((n) => n >= 0 && n <= 8);
export const patternToString = (p: number[]) => p.join('-');

export async function getLockKind(): Promise<LockKind | null> {
  if (!(await SecureStore.getItemAsync(PIN_KEY))) return null;
  return ((await SecureStore.getItemAsync(KIND_KEY)) as LockKind) ?? 'pin';
}
export const hasPin = async () => !!(await getLockKind());

export async function setSecret(kind: LockKind, value: string) {
  const salt = Crypto.randomUUID();
  await SecureStore.setItemAsync(SALT_KEY, salt);
  await SecureStore.setItemAsync(PIN_KEY, await hash(value, salt));
  await SecureStore.setItemAsync(KIND_KEY, kind);
  await SecureStore.deleteItemAsync(ATTEMPTS_KEY);
}
export async function removePin() {
  await Promise.all([PIN_KEY, SALT_KEY, ATTEMPTS_KEY, KIND_KEY].map((k) => SecureStore.deleteItemAsync(k)));
}

interface Attempts { count: number; lockedUntil: number }
async function getAttempts(): Promise<Attempts> {
  const raw = await SecureStore.getItemAsync(ATTEMPTS_KEY);
  return raw ? JSON.parse(raw) : { count: 0, lockedUntil: 0 };
}

/** Confere PIN/padrão. Após 5 erros, bloqueia por 5 min (anti força bruta). */
export async function verifySecret(value: string): Promise<{ ok: boolean; lockedMs: number; remaining: number }> {
  const a = await getAttempts();
  if (a.lockedUntil > Date.now()) return { ok: false, lockedMs: a.lockedUntil - Date.now(), remaining: 0 };
  const [stored, salt] = await Promise.all([SecureStore.getItemAsync(PIN_KEY), SecureStore.getItemAsync(SALT_KEY)]);
  if (stored && salt && (await hash(value, salt)) === stored) {
    await SecureStore.deleteItemAsync(ATTEMPTS_KEY);
    return { ok: true, lockedMs: 0, remaining: MAX_ATTEMPTS };
  }
  const count = a.count + 1;
  const next: Attempts = count >= MAX_ATTEMPTS ? { count: 0, lockedUntil: Date.now() + LOCKOUT_MS } : { count, lockedUntil: 0 };
  await SecureStore.setItemAsync(ATTEMPTS_KEY, JSON.stringify(next));
  return { ok: false, lockedMs: next.lockedUntil ? LOCKOUT_MS : 0, remaining: MAX_ATTEMPTS - count };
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
    (t.pixKeyType === undefined || ['cpf', 'cnpj', 'email', 'telefone', 'aleatoria'].includes(t.pixKeyType))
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
