export const AUTH_REDIRECT = 'kmmpay://auth'; // links dos e-mails voltam para o app
import * as SecureStore from 'expo-secure-store';
import { supabase } from './supabase';
import { rememberLoginPassword, rewrapWithPassword } from './backup';

/**
 * Autenticação com Supabase Auth (projeto kmmpay):
 * cadastro com confirmação por código no e-mail, login com senha,
 * redefinição de senha por código enviado ao e-mail.
 */

/* ---------- Validações (as mesmas regras são exigidas no servidor) ---------- */
export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;
const COMMON = ['123456', 'senha', 'password', 'qwerty', 'abc123', 'admin', '111111', 'mudar', 'brasil', 'kmmpay'];
export const OTP_LENGTH = 6;
export const RESEND_COOLDOWN_S = 60;

export const normalizeEmail = (e: string) => e.trim().toLowerCase();

export function validateName(n: string): string | null {
  const v = n.trim();
  if (v.length < 2) return 'Informe seu nome (mínimo 2 letras).';
  if (v.length > 60) return 'Nome muito longo (máximo 60 caracteres).';
  if (!/^[\p{L}\s'.-]+$/u.test(v)) return 'Use apenas letras no nome.';
  return null;
}
export const validateEmail = (e: string) => (EMAIL_RE.test(normalizeEmail(e)) ? null : 'Informe um e-mail válido, por exemplo nome@empresa.com.');
export const validateOtp = (c: string) => (new RegExp(`^\\d{${OTP_LENGTH}}$`).test(c) ? null : `Digite o código de ${OTP_LENGTH} dígitos enviado ao seu e-mail.`);

export interface PasswordCheck { label: string; ok: boolean }
export function passwordChecks(pw: string, ctx: { name?: string; email?: string } = {}): PasswordCheck[] {
  const lower = pw.toLowerCase();
  const user = (ctx.email ?? '').split('@')[0].toLowerCase();
  const firstName = (ctx.name ?? '').trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  return [
    { label: 'Mínimo de 8 caracteres', ok: pw.length >= 8 && pw.length <= 72 },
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

/* ---------- Mensagens de erro em português (sem revelar se o e-mail existe) ---------- */
export type Result<T = {}> = ({ ok: true } & T) | { ok: false; error: string; code?: string };

function translate(err: any): { ok: false; error: string; code?: string } {
  const code: string = err?.code ?? '';
  const msg: string = (err?.message ?? '').toLowerCase();
  if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) return { ok: false, code: 'email_not_confirmed', error: 'Confirme seu e-mail com o código que enviamos.' };
  if (code === 'invalid_credentials' || msg.includes('invalid login')) return { ok: false, error: 'E-mail ou senha incorretos.' };
  if (code === 'otp_expired' || msg.includes('expired') || msg.includes('invalid otp') || msg.includes('token has expired')) return { ok: false, error: 'Código inválido ou expirado. Peça um novo código.' };
  if (code === 'weak_password' || msg.includes('password')) return { ok: false, error: 'A senha não atende aos requisitos de segurança.' };
  if (code === 'same_password') return { ok: false, error: 'A nova senha deve ser diferente da atual.' };
  if (code.includes('rate_limit') || msg.includes('rate limit') || msg.includes('security purposes')) return { ok: false, error: 'Muitas solicitações. Aguarde alguns minutos e tente novamente.' };
  if (msg.includes('network') || msg.includes('fetch')) return { ok: false, error: 'Sem conexão com a internet. Verifique e tente novamente.' };
  return { ok: false, error: 'Não foi possível concluir agora. Tente novamente em instantes.' };
}

/* ---------- Bloqueio local progressivo (além do limite do servidor) ---------- */
const ATTEMPTS_KEY = 'kmmpay_login_attempts';
interface Attempts { count: number; lockedUntil: number }
async function getAttempts(): Promise<Attempts> {
  const raw = await SecureStore.getItemAsync(ATTEMPTS_KEY);
  return raw ? JSON.parse(raw) : { count: 0, lockedUntil: 0 };
}
async function failAttempt(): Promise<Attempts> {
  const a = await getAttempts();
  const count = a.count + 1;
  const lockedUntil = count >= 5 ? Date.now() + Math.min(60, 2 ** (count - 5)) * 60_000 : 0;
  const next = { count, lockedUntil };
  await SecureStore.setItemAsync(ATTEMPTS_KEY, JSON.stringify(next));
  return next;
}
async function lockedMessage(): Promise<string | null> {
  const a = await getAttempts();
  return a.lockedUntil > Date.now() ? `Muitas tentativas. Tente novamente em ${Math.ceil((a.lockedUntil - Date.now()) / 60000)} min.` : null;
}

/* ---------- Cadastro ---------- */
/** Cria a conta. Se a confirmação de e-mail estiver ativa, retorna needsConfirmation. */
export async function signUp(name: string, email: string, password: string): Promise<Result<{ needsConfirmation: boolean }>> {
  const err = validateName(name) ?? validateEmail(email);
  if (err) return { ok: false, error: err };
  if (!isStrongPassword(password, { name, email })) return { ok: false, error: 'A senha não atende aos requisitos de segurança.' };
  const { data, error } = await supabase.auth.signUp({ email: normalizeEmail(email), password, options: { data: { name: name.trim() }, emailRedirectTo: AUTH_REDIRECT } });
  if (error) return translate(error);
  return { ok: true, needsConfirmation: !data.session };
}

export async function confirmSignUp(email: string, token: string): Promise<Result> {
  markInteractive();
  const { error } = await supabase.auth.verifyOtp({ email: normalizeEmail(email), token, type: 'signup' });
  return error ? translate(error) : { ok: true };
}
export async function resendSignUpCode(email: string): Promise<Result> {
  const { error } = await supabase.auth.resend({ type: 'signup', email: normalizeEmail(email), options: { emailRedirectTo: AUTH_REDIRECT } });
  return error ? translate(error) : { ok: true };
}

/* ---------- Login ---------- */
export async function login(email: string, password: string): Promise<Result> {
  const locked = await lockedMessage();
  if (locked) return { ok: false, error: locked };
  markInteractive();
  const { error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
  if (error) {
    const t = translate(error);
    if (t.code === 'email_not_confirmed') return t;
    if (error.code === 'invalid_credentials' || error.message?.toLowerCase().includes('invalid login')) {
      const n = await failAttempt();
      if (n.lockedUntil) return { ok: false, error: `Muitas tentativas. Acesso bloqueado por ${Math.ceil((n.lockedUntil - Date.now()) / 60000)} min.` };
      return { ok: false, error: `E-mail ou senha incorretos. ${5 - n.count} tentativa(s) antes do bloqueio temporário.` };
    }
    return t;
  }
  rememberLoginPassword(password); // só na memória, para abrir um backup num celular novo
  await SecureStore.deleteItemAsync(ATTEMPTS_KEY);
  return { ok: true };
}

/* Login digitado agora (senha/código): dispensa o PIN/biometria nesta abertura. */
let interactiveLoginAt = 0;
const markInteractive = () => (interactiveLoginAt = Date.now());
export const isFreshInteractiveLogin = () => Date.now() - interactiveLoginAt < 30_000;

/* ---------- Controle do fluxo de recuperação ----------
 * verifyOtp(recovery) já cria uma sessão; o app só deve entrar depois que a nova senha for salva. */
let recovering = false;
export const isRecovering = () => recovering;
const listeners = new Set<() => void>();
export function onRecoveryFinished(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/* ---------- Redefinição pelo link do e-mail ----------
 * O link abre o app com uma sessão temporária; o app só entra depois que a nova senha for salva. */
let linkRecoveryPending = false;
const recoveryAsk = new Set<() => void>();
export const isLinkRecoveryPending = () => linkRecoveryPending;
export function onLinkRecovery(cb: () => void) {
  recoveryAsk.add(cb);
  return () => { recoveryAsk.delete(cb); };
}
export function beginLinkRecovery() {
  recovering = true;
}
export function linkRecoveryReady() {
  linkRecoveryPending = true;
  recoveryAsk.forEach((l) => l());
}
function endLinkRecovery() {
  linkRecoveryPending = false;
  recovering = false;
  listeners.forEach((l) => l());
}
/** Salva a nova senha na sessão aberta pelo link. */
export async function finishLinkRecovery(newPassword: string): Promise<Result> {
  const { data } = await supabase.auth.getSession();
  const email = data.session?.user.email ?? '';
  if (!isStrongPassword(newPassword, { email })) return { ok: false, error: 'A nova senha não atende aos requisitos de segurança.' };
  const u = await supabase.auth.updateUser({ password: newPassword });
  if (u.error) return translate(u.error);
  if (data.session) {
    await rewrapWithPassword(data.session.user.id, newPassword).catch(() => {});
    rememberLoginPassword(newPassword);
  }
  await SecureStore.deleteItemAsync(ATTEMPTS_KEY);
  markInteractive();
  endLinkRecovery();
  return { ok: true };
}
/** Link recusado: sai do modo de recuperação sem mexer em sessão nenhuma. */
export function abortLinkRecovery() {
  endLinkRecovery();
}
export async function cancelLinkRecovery() {
  await supabase.auth.signOut().catch(() => {});
  endLinkRecovery();
}

/* ---------- Esqueci a senha: link ou código por e-mail ---------- */
/** Envia o código de redefinição. Sempre responde ok (não revela se o e-mail tem conta). */
export async function requestPasswordReset(email: string): Promise<Result> {
  const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email), { redirectTo: `${AUTH_REDIRECT}?flow=recovery` });
  if (error) {
    const t = translate(error);
    if (t.error.startsWith('Muitas') || t.error.startsWith('Sem conexão')) return t;
  }
  return { ok: true };
}

/** Valida o código recebido e define a nova senha. */
export async function resetPassword(email: string, token: string, newPassword: string): Promise<Result> {
  const locked = await lockedMessage();
  if (locked) return { ok: false, error: locked };
  if (!isStrongPassword(newPassword, { email })) return { ok: false, error: 'A nova senha não atende aos requisitos de segurança.' };
  recovering = true;
  try {
    const v = await supabase.auth.verifyOtp({ email: normalizeEmail(email), token, type: 'recovery' });
    if (v.error) {
      await failAttempt();
      return translate(v.error);
    }
    const u = await supabase.auth.updateUser({ password: newPassword });
    if (u.error) {
      await supabase.auth.signOut();
      return translate(u.error);
    }
    await SecureStore.deleteItemAsync(ATTEMPTS_KEY);
    markInteractive();
    return { ok: true };
  } finally {
    recovering = false;
    listeners.forEach((l) => l());
  }
}

/* ---------- Conta ---------- */
export async function changePassword(current: string, next: string): Promise<Result> {
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email;
  if (!email) return { ok: false, error: 'Sessão expirada. Entre novamente.' };
  if (current === next) return { ok: false, error: 'A nova senha deve ser diferente da atual.' };
  if (!isStrongPassword(next, { email, name: data.user?.user_metadata?.name })) return { ok: false, error: 'A nova senha não atende aos requisitos de segurança.' };
  // confirma a senha atual antes de trocar
  const re = await supabase.auth.signInWithPassword({ email, password: current });
  if (re.error) return { ok: false, error: 'Senha atual incorreta.' };
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return translate(error);
  await rewrapWithPassword(data.user!.id, next).catch(() => {});
  return { ok: true };
}

export async function getProfile() {
  const { data } = await supabase.auth.getSession();
  const u = data.session?.user;
  return u ? { id: u.id, name: (u.user_metadata?.name as string) ?? '', email: u.email ?? '' } : null;
}

export const logout = () => supabase.auth.signOut();

/** Exclui a conta no servidor (LGPD art. 18, VI) e encerra a sessão. */
export async function deleteAccount() {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw new Error('Não foi possível excluir a conta agora. Verifique a internet e tente novamente.');
  await supabase.auth.signOut().catch(() => {});
  await SecureStore.deleteItemAsync(ATTEMPTS_KEY);
}
