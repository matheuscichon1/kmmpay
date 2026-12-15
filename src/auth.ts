import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

/**
 * Conta local (sem servidor). Senha guardada como PBKDF2-SHA256 + salt aleatório
 * no armazenamento seguro do Android (Keystore). Nunca é salva em texto puro.
 */
const ACCOUNT_KEY = 'kmmpay_account';
const SESSION_KEY = 'kmmpay_session';
const LOGIN_ATTEMPTS_KEY = 'kmmpay_login_attempts';
const ITERATIONS = 60_000;
const SESSION_DAYS = 30;

export interface Account {
  name: string;
  email: string;
  hash: string;
  salt: string;
  iterations: number;
  recoveryHash: string;
  recoverySalt: string;
  createdAt: string;
  passwordChangedAt: string;
}

/* ---------- Validações ---------- */
export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;
const COMMON = ['123456', 'senha', 'password', 'qwerty', 'abc123', 'admin', '111111', 'mudar', 'brasil', 'kmmpay'];

export const normalizeEmail = (e: string) => e.trim().toLowerCase();

export function validateName(n: string): string | null {
  const v = n.trim();
  if (v.length < 2) return 'Informe seu nome (mínimo 2 letras).';
  if (v.length > 60) return 'Nome muito longo (máximo 60 caracteres).';
  if (!/^[\p{L}\s'.-]+$/u.test(v)) return 'Use apenas letras no nome.';
  return null;
}

export function validateEmail(e: string): string | null {
  return EMAIL_RE.test(normalizeEmail(e)) ? null : 'Informe um e-mail válido, por exemplo nome@empresa.com.';
}

export interface PasswordCheck { label: string; ok: boolean }
export function passwordChecks(pw: string, ctx: { name?: string; email?: string } = {}): PasswordCheck[] {
  const lower = pw.toLowerCase();
  const user = (ctx.email ?? '').split('@')[0].toLowerCase();
  const firstName = (ctx.name ?? '').trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  return [
    { label: 'Mínimo de 8 caracteres', ok: pw.length >= 8 && pw.length <= 128 },
    { label: 'Uma letra maiúscula', ok: /[A-Z]/.test(pw) },
    { label: 'Uma letra minúscula', ok: /[a-z]/.test(pw) },
    { label: 'Um número', ok: /\d/.test(pw) },
    { label: 'Um caractere especial (!@#$...)', ok: /[^A-Za-z0-9]/.test(pw) },
    {
      label: 'Não conter seu nome, e-mail ou senhas comuns',
      ok: pw.length > 0 && !COMMON.some((c) => lower.includes(c)) && !(user.length >= 3 && lower.includes(user)) && !(firstName.length >= 3 && lower.includes(firstName)) && !/(.)\1{2,}/.test(pw),
    },
  ];
}
export const passwordStrength = (pw: string, ctx = {}) => {
  const n = passwordChecks(pw, ctx).filter((c) => c.ok).length + (pw.length >= 12 ? 1 : 0);
  return n <= 3 ? { score: 1, label: 'Fraca' } : n <= 5 ? { score: 2, label: 'Média' } : { score: 3, label: 'Forte' };
};
export const isStrongPassword = (pw: string, ctx = {}) => passwordChecks(pw, ctx).every((c) => c.ok);

/* ---------- Hash ---------- */
async function derive(secret: string, salt: string, iterations = ITERATIONS) {
  const out = await pbkdf2Async(sha256, utf8ToBytes(secret), utf8ToBytes(salt), { c: iterations, dkLen: 32, asyncTick: 20 });
  return bytesToHex(out);
}
/** Comparação em tempo constante. */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const newSalt = () => bytesToHex(Crypto.getRandomBytes(16));

/** Código de recuperação no formato XXXX-XXXX-XXXX (sem caracteres ambíguos). */
function newRecoveryCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = Crypto.getRandomBytes(12);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}
const normCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '');

/* ---------- Conta ---------- */
export async function getAccount(): Promise<Account | null> {
  const raw = await SecureStore.getItemAsync(ACCOUNT_KEY);
  return raw ? (JSON.parse(raw) as Account) : null;
}
export async function getProfile() {
  const a = await getAccount();
  return a ? { name: a.name, email: a.email, createdAt: a.createdAt } : null;
}

/** Cria a conta e devolve o código de recuperação (exibido uma única vez). */
export async function register(name: string, email: string, password: string): Promise<string> {
  const err = validateName(name) ?? validateEmail(email);
  if (err) throw new Error(err);
  if (!isStrongPassword(password, { name, email })) throw new Error('A senha não atende aos requisitos de segurança.');
  const salt = newSalt();
  const recovery = newRecoveryCode();
  const recoverySalt = newSalt();
  const now = new Date().toISOString();
  const acc: Account = {
    name: name.trim(),
    email: normalizeEmail(email),
    salt,
    iterations: ITERATIONS,
    hash: await derive(password, salt),
    recoverySalt,
    recoveryHash: await derive(normCode(recovery), recoverySalt),
    createdAt: now,
    passwordChangedAt: now,
  };
  await SecureStore.setItemAsync(ACCOUNT_KEY, JSON.stringify(acc));
  await startSession();
  return recovery;
}

/* ---------- Tentativas (bloqueio progressivo) ---------- */
interface Attempts { count: number; lockedUntil: number }
async function getAttempts(): Promise<Attempts> {
  const raw = await SecureStore.getItemAsync(LOGIN_ATTEMPTS_KEY);
  return raw ? JSON.parse(raw) : { count: 0, lockedUntil: 0 };
}
async function failAttempt(): Promise<Attempts> {
  const a = await getAttempts();
  const count = a.count + 1;
  // após 5 erros: 1 min, 2 min, 4 min... até 1h
  const lockedUntil = count >= 5 ? Date.now() + Math.min(60, 2 ** (count - 5)) * 60_000 : 0;
  const next = { count, lockedUntil };
  await SecureStore.setItemAsync(LOGIN_ATTEMPTS_KEY, JSON.stringify(next));
  return next;
}

export type LoginResult = { ok: true } | { ok: false; error: string };

export async function login(email: string, password: string): Promise<LoginResult> {
  const a = await getAttempts();
  if (a.lockedUntil > Date.now()) return { ok: false, error: `Muitas tentativas. Tente novamente em ${Math.ceil((a.lockedUntil - Date.now()) / 60000)} min.` };
  const acc = await getAccount();
  // mensagem genérica: não revela se o e-mail existe
  const generic = 'E-mail ou senha incorretos.';
  const valid = !!acc && normalizeEmail(email) === acc.email && safeEqual(await derive(password, acc.salt, acc.iterations), acc.hash);
  if (!valid) {
    const n = await failAttempt();
    if (n.lockedUntil) return { ok: false, error: `Muitas tentativas. Acesso bloqueado por ${Math.ceil((n.lockedUntil - Date.now()) / 60000)} min.` };
    return { ok: false, error: `${generic} ${5 - n.count} tentativa(s) antes do bloqueio temporário.` };
  }
  await SecureStore.deleteItemAsync(LOGIN_ATTEMPTS_KEY);
  await startSession();
  return { ok: true };
}

export async function changePassword(current: string, next: string): Promise<LoginResult> {
  const acc = await getAccount();
  if (!acc) return { ok: false, error: 'Conta não encontrada.' };
  if (!safeEqual(await derive(current, acc.salt, acc.iterations), acc.hash)) return { ok: false, error: 'Senha atual incorreta.' };
  if (current === next) return { ok: false, error: 'A nova senha deve ser diferente da atual.' };
  if (!isStrongPassword(next, acc)) return { ok: false, error: 'A nova senha não atende aos requisitos de segurança.' };
  await savePassword(acc, next);
  return { ok: true };
}

/** Redefine a senha usando o código de recuperação; gera um novo código. */
export async function resetWithRecovery(email: string, code: string, next: string): Promise<{ ok: true; newCode: string } | { ok: false; error: string }> {
  const a = await getAttempts();
  if (a.lockedUntil > Date.now()) return { ok: false, error: `Muitas tentativas. Tente novamente em ${Math.ceil((a.lockedUntil - Date.now()) / 60000)} min.` };
  const acc = await getAccount();
  const valid = !!acc && normalizeEmail(email) === acc.email && safeEqual(await derive(normCode(code), acc.recoverySalt), acc.recoveryHash);
  if (!valid || !acc) {
    await failAttempt();
    return { ok: false, error: 'E-mail ou código de recuperação incorretos.' };
  }
  if (!isStrongPassword(next, acc)) return { ok: false, error: 'A nova senha não atende aos requisitos de segurança.' };
  const newCode = newRecoveryCode();
  acc.recoverySalt = newSalt();
  acc.recoveryHash = await derive(normCode(newCode), acc.recoverySalt);
  await savePassword(acc, next);
  await SecureStore.deleteItemAsync(LOGIN_ATTEMPTS_KEY);
  await startSession();
  return { ok: true, newCode };
}

async function savePassword(acc: Account, pw: string) {
  acc.salt = newSalt();
  acc.iterations = ITERATIONS;
  acc.hash = await derive(pw, acc.salt);
  acc.passwordChangedAt = new Date().toISOString();
  await SecureStore.setItemAsync(ACCOUNT_KEY, JSON.stringify(acc));
}

/* ---------- Sessão ---------- */
async function startSession() {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify({ token: bytesToHex(Crypto.getRandomBytes(16)), expiresAt: Date.now() + SESSION_DAYS * 86_400_000 }));
}
export async function hasValidSession() {
  const raw = await SecureStore.getItemAsync(SESSION_KEY);
  if (!raw) return false;
  try {
    return JSON.parse(raw).expiresAt > Date.now();
  } catch {
    return false;
  }
}
export const logout = () => SecureStore.deleteItemAsync(SESSION_KEY);
export async function deleteAccount() {
  await Promise.all([ACCOUNT_KEY, SESSION_KEY, LOGIN_ATTEMPTS_KEY].map((k) => SecureStore.deleteItemAsync(k)));
}
