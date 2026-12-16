import * as SecureStore from 'expo-secure-store';

/* ---------- Reinício por troca de tema ----------
 * Trocar claro/escuro reinicia o app para aplicar as cores. Se ele estava
 * desbloqueado e em primeiro plano, o reinício não pede PIN de novo.
 * A marca vale 15 s e é apagada ao ser lida. */
const THEME_RELOAD_KEY = 'kmmpay_theme_reload';
let unlockedNow = false;
export const setUnlockedNow = (v: boolean) => { unlockedNow = v; };
export async function markThemeReload() {
  if (unlockedNow) await SecureStore.setItemAsync(THEME_RELOAD_KEY, String(Date.now()));
}
export async function consumeThemeReload(): Promise<boolean> {
  const v = await SecureStore.getItemAsync(THEME_RELOAD_KEY).catch(() => null);
  if (!v) return false;
  await SecureStore.deleteItemAsync(THEME_RELOAD_KEY).catch(() => {});
  const age = Date.now() - Number(v);
  return age >= 0 && age < 15_000;
}
