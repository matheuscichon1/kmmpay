import * as Application from 'expo-application';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { Alert, Platform } from 'react-native';

/** Atualizador do APK: para mudanças nativas que a atualização pelo ar não cobre.
 * O manifesto e o APK ficam no Storage público do Supabase (pasta updates/apk).
 * Integridade: MD5 conferido contra o manifesto (HTTPS) e, na instalação, o Android
 * só aceita o APK se for assinado com a mesma chave do app já instalado. */
const BASE = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/public/updates/apk`;

export interface ApkManifest { versionCode: number; versionName: string; file: string; md5: string; size: number; notes?: string }

import { isNewer } from './apkVersion';
export { isNewer };

async function fetchManifest(): Promise<ApkManifest | null> {
  const r = await fetch(`${BASE}/latest.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) return null;
  const m = (await r.json()) as ApkManifest;
  if (!/^[A-Za-z0-9._-]+\.apk$/.test(m.file) || !/^[0-9a-f]{32}$/.test(m.md5)) return null;
  return m;
}

let busy = false;

/** true quando há APK novo (e o usuário foi avisado). */
export async function checkApkUpdate(silent = true): Promise<boolean> {
  if (Platform.OS !== 'android' || __DEV__ || busy) return false;
  try {
    const m = await fetchManifest();
    const installed = Number(Application.nativeBuildVersion ?? 0);
    if (!m || !isNewer(m, installed)) return false;
    const mb = (m.size / 1048576).toFixed(0);
    Alert.alert(
      `Nova versão ${m.versionName}`,
      `${m.notes ? m.notes + '\n\n' : ''}Esta versão precisa ser instalada (${mb} MB). Seus dados ficam guardados.`,
      [{ text: 'Depois', style: 'cancel' }, { text: 'Baixar e instalar', onPress: () => install(m) }],
    );
    return true;
  } catch {
    if (!silent) Alert.alert('Atualizações', 'Não foi possível verificar a versão do aplicativo agora.');
    return false;
  }
}

async function install(m: ApkManifest) {
  busy = true;
  const dest = `${FileSystem.cacheDirectory}kmmpay-update.apk`;
  try {
    await FileSystem.deleteAsync(dest, { idempotent: true });
    Alert.alert('Baixando', 'O download começou. A tela de instalação abre sozinha ao terminar.');
    const r = await FileSystem.downloadAsync(`${BASE}/${m.file}`, dest);
    if (r.status !== 200) throw new Error('download');
    const info = await FileSystem.getInfoAsync(dest, { md5: true });
    if (!info.exists || info.md5 !== m.md5) {
      await FileSystem.deleteAsync(dest, { idempotent: true });
      Alert.alert('Atualização', 'O arquivo baixado não confere. Nada foi instalado; tente de novo mais tarde.');
      return;
    }
    const uri = await FileSystem.getContentUriAsync(dest);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: uri,
      type: 'application/vnd.android.package-archive',
      flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
    });
  } catch {
    Alert.alert(
      'Atualização',
      'Não foi possível concluir. Se o Android pedir, permita "Instalar apps desta fonte" para o KMM Pay e tente de novo em Ajustes › Buscar atualização.',
    );
  } finally {
    busy = false;
  }
}
