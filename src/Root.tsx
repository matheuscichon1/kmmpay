import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Appearance, AppState } from 'react-native';
import { markThemeReload } from './themeReload';
import * as Updates from 'expo-updates';
import { applyTheme, isDark, normalizeMode, resolveMode, THEME_KEY, themeMode } from './theme';

/** Lê o tema salvo e só então carrega o app, para todas as telas já nascerem com as cores certas. */
export default function Root() {
  const [App, setApp] = useState<React.ComponentType | null>(null);
  useEffect(() => {
    (async () => {
      applyTheme(normalizeMode(await AsyncStorage.getItem(THEME_KEY).catch(() => null)));
      setApp(() => require('./App').default);
    })();
    // No modo automático, segue a troca claro/escuro do celular com o app aberto
    const sub = Appearance.addChangeListener(() => {
      if (themeMode === 'system' && (resolveMode('system') === 'amoled') !== isDark && AppState.currentState === 'active') markThemeReload().finally(() => Updates.reloadAsync().catch(() => {}));
    });
    return () => sub.remove();
  }, []);
  return App ? <SafeAreaProvider><App /></SafeAreaProvider> : <View style={{ flex: 1, backgroundColor: '#16202D' }} />;
}
