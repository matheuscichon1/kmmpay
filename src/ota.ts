import * as Updates from 'expo-updates';
import { Alert } from 'react-native';
import Constants from 'expo-constants';
import { checkApkUpdate } from './apkUpdate';

/** Versão exibida em Ajustes: versão do APK + atualização pelo ar em uso. */
export function versionLabel(): string {
  const v = Constants.expoConfig?.version ?? '';
  if (!Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.updateId) return `Versão ${v}`;
  return `Versão ${v} · atualização ${Updates.updateId.slice(0, 8)}`;
}

/** Procura atualização; se houver, baixa e oferece reiniciar. silent=true não avisa quando não há. */
export async function checkForUpdate(silent = true) {
  if (await checkApkUpdate(silent)) return; // versão nativa nova tem prioridade
  if (__DEV__ || !Updates.isEnabled) {
    if (!silent) Alert.alert('Atualizações', 'Disponível apenas no app instalado.');
    return;
  }
  try {
    const r = await Updates.checkForUpdateAsync();
    if (!r.isAvailable) {
      if (!silent) Alert.alert('Atualizações', 'Você já está na versão mais recente.');
      return;
    }
    await Updates.fetchUpdateAsync();
    Alert.alert('Nova versão pronta', 'Reiniciar o app agora para usar a versão nova?', [
      { text: 'Depois', style: 'cancel' },
      { text: 'Reiniciar', onPress: () => Updates.reloadAsync() },
    ]);
  } catch {
    if (!silent) Alert.alert('Atualizações', 'Não foi possível verificar agora. Confira a internet e tente de novo.');
  }
}
