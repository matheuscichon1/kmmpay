import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';

/**
 * Sessão guardada no armazenamento seguro do Android (Keystore).
 * O SecureStore limita cada valor a ~2 KB, então o token é dividido em partes.
 */
const CHUNK = 1800;
const safeKey = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');
const SecureStorage = {
  async getItem(key: string) {
    const k = safeKey(key);
    const n = Number(await SecureStore.getItemAsync(`${k}_n`));
    if (!n) return null;
    const parts = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(`${k}_${i}`)));
    return parts.some((p) => p === null) ? null : parts.join('');
  },
  async setItem(key: string, value: string) {
    const k = safeKey(key);
    await this.removeItem(key);
    const n = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${k}_${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(`${k}_n`, String(n));
  },
  async removeItem(key: string) {
    const k = safeKey(key);
    const n = Number(await SecureStore.getItemAsync(`${k}_n`));
    for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${k}_${i}`);
    await SecureStore.deleteItemAsync(`${k}_n`);
  },
};

export const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_KEY!, {
  auth: {
    storage: SecureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce', // o link do e-mail só funciona no aparelho que pediu (sem sessão forjada por link)
  },
});

// Renova o token só com o app em primeiro plano
AppState.addEventListener('change', (st) => {
  if (st === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
