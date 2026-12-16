import * as Linking from 'expo-linking';
import { Alert } from 'react-native';
import { supabase } from './supabase';
import { beginLinkRecovery, cancelLinkRecovery, linkRecoveryReady } from './auth';

export { AUTH_REDIRECT } from './auth';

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
  const recovery = p.type === 'recovery';
  if (recovery) beginLinkRecovery(); // a sessão do link não abre o app antes da nova senha
  try {
    if (p.access_token && p.refresh_token) {
      await supabase.auth.setSession({ access_token: p.access_token, refresh_token: p.refresh_token });
    } else if (p.token_hash && p.type) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: p.token_hash, type: p.type as 'signup' | 'email' | 'recovery' });
      if (error) throw error;
    } else if (p.code) {
      const { error } = await supabase.auth.exchangeCodeForSession(p.code);
      if (error) throw error;
    } else {
      if (recovery) await cancelLinkRecovery();
      return;
    }
    if (recovery) return linkRecoveryReady();
    Alert.alert('E-mail confirmado', 'Sua conta está ativa.');
  } catch {
    if (recovery) {
      await cancelLinkRecovery();
      Alert.alert('Link inválido', 'O link expirou ou já foi usado. Peça um novo em "Esqueci minha senha".');
    } else Alert.alert('E-mail confirmado', 'Agora entre com seu e-mail e senha.');
  }
}

export function listenAuthLinks() {
  Linking.getInitialURL().then(handleAuthLink);
  const sub = Linking.addEventListener('url', (e) => handleAuthLink(e.url));
  return () => sub.remove();
}
