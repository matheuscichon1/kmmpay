import * as Linking from 'expo-linking';
import { Alert } from 'react-native';
import { supabase } from './supabase';
import { abortLinkRecovery, beginLinkRecovery, linkRecoveryReady } from './auth';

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

/**
 * Trata o link do e-mail. Só aceita o fluxo PKCE (?code=): a troca do código exige o segredo
 * guardado neste aparelho quando o cadastro/redefinição foi pedido, então um link forjado
 * por outro app ou site não consegue abrir sessão nem trocar de conta.
 */
export async function handleAuthLink(url: string | null) {
  if (!url || !url.startsWith('kmmpay://auth')) return;
  const p = params(url);
  if (p.error_description || p.error) {
    Alert.alert('Link inválido', 'O link expirou ou já foi usado. Entre com e-mail e senha ou peça um novo link.');
    return;
  }
  if (!p.code || !/^[A-Za-z0-9-]{8,200}$/.test(p.code)) return;
  const { data: cur } = await supabase.auth.getSession();
  if (cur.session) return; // já há alguém conectado: link ignorado
  const recovery = p.flow === 'recovery';
  if (recovery) beginLinkRecovery(); // a sessão do link não abre o app antes da nova senha
  const { error } = await supabase.auth.exchangeCodeForSession(p.code);
  if (error) {
    if (recovery) {
      abortLinkRecovery();
      Alert.alert('Link inválido', 'Abra o link no mesmo celular em que pediu a nova senha, ou peça um novo em "Esqueci minha senha".');
    } else Alert.alert('E-mail confirmado', 'Agora entre com seu e-mail e senha.');
    return;
  }
  if (recovery) return linkRecoveryReady();
  Alert.alert('E-mail confirmado', 'Sua conta está ativa.');
}

export function listenAuthLinks() {
  Linking.getInitialURL().then(handleAuthLink);
  const sub = Linking.addEventListener('url', (e) => handleAuthLink(e.url));
  return () => sub.remove();
}
