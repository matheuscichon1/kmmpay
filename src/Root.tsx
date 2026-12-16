import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { applyTheme, THEME_KEY, ThemeMode } from './theme';

/** Lê o tema salvo e só então carrega o app, para todas as telas já nascerem com as cores certas. */
export default function Root() {
  const [App, setApp] = useState<React.ComponentType | null>(null);
  useEffect(() => {
    (async () => {
      const saved = (await AsyncStorage.getItem(THEME_KEY).catch(() => null)) as ThemeMode | null;
      applyTheme(saved && ['system', 'light', 'dark', 'amoled'].includes(saved) ? saved : 'system');
      setApp(() => require('./App').default);
    })();
  }, []);
  return App ? <App /> : <View style={{ flex: 1, backgroundColor: '#16202D' }} />;
}
