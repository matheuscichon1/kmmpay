import * as Linking from 'expo-linking';
import { Alert } from 'react-native';
import { supabase } from './supabase';

/** Endereço para onde os links dos e-mails do Supabase voltam: abre o próprio app. */
export const AUTH_REDIRECT = 'kmmpay://auth';

function params(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const [, rest = ''] = url.split('?');
  const [query, hash = ''] = rest.includes('#') ? rest.split('#') : [rest, url.split('#')[1] ?? ''];
  for (const part of [query, hash, url.includes('?') ? '' : (url.split('#')[1] ?? '')]) {
    new URLSearchParams(part).forEach((v, k) => { out[k] = v; });
  }
  return out;
}

/** Trata o link de confirmação de e-mail aberto pelo usuário. */
export async function handleAuthLink(url: string | null) {
  if (!url || !url.startsWith('kmmpay://')) return;
  const p = params(url);
  if (p.error_description || p.error) {
    Alert.alert('Link inválido', 'O link expirou ou já foi usado. Entre com e-mail e senha ou peça um novo código.');
    return;
  }
  if (p.type === 'recovery') {
    Alert.alert('Redefinir senha', 'Use o código de 6 dígitos do e-mail na tela "Esqueci a senha".');
    return;
  }
  try {
    if (p.access_token && p.refresh_token) {
      await supabase.auth.setSession({ access_token: p.access_token, refresh_token: p.refresh_token });
    } else if (p.token_hash && p.type) {
      await supabase.auth.verifyOtp({ token_hash: p.token_hash, type: p.type as 'signup' | 'email' });
    } else if (p.code) {
      await supabase.auth.exchangeCodeForSession(p.code);
    } else return;
    Alert.alert('E-mail confirmado', 'Sua conta está ativa.');
  } catch {
    Alert.alert('E-mail confirmado', 'Agora entre com seu e-mail e senha.');
  }
}

export function listenAuthLinks() {
  Linking.getInitialURL().then(handleAuthLink);
  const sub = Linking.addEventListener('url', (e) => handleAuthLink(e.url));
  return () => sub.remove();
}
