import { Appearance } from 'react-native';

// Paleta baseada na identidade visual KMM Tecnologia
export type ThemeMode = 'system' | 'light' | 'amoled';
export const THEME_KEY = '@kmmpay/theme';

const light = {
  bg: '#F4F6FA',
  card: '#FFFFFF',
  border: '#E3E8EF',
  text: '#16202D', // azul-marinho da marca
  muted: '#5F6B80', // cinza-azulado de "TECNOLOGIA"
  primary: '#3348C8', // azul do check
  primarySoft: '#93A5FF', // lilás-azulado do check (fundo escuro)
  navy: '#16202D',
  receita: '#1E9E6A',
  despesa: '#D94848',
  warn: '#E08A00',
  onPrimary: '#FFFFFF',
  surfaceAlt: '#ECF0F5',
  primaryTint: '#E4E9FF',
  pressed: '#DDE3EC',
};

const dark: typeof light = {
  bg: '#0F1622',
  card: '#182231',
  border: '#263247',
  text: '#E8ECF3',
  muted: '#9AA6BA',
  primary: '#7C8FFF',
  primarySoft: '#93A5FF',
  navy: '#22304A',
  receita: '#3CC48C',
  despesa: '#FF6B6B',
  warn: '#FFB547',
  onPrimary: '#0B1020',
  surfaceAlt: '#222D3F',
  primaryTint: '#26305A',
  pressed: '#2A3650',
};

// AMOLED: preto puro no fundo (pixels apagados economizam bateria)
const amoled: typeof light = {
  ...dark,
  bg: '#000000',
  card: '#0B0D12',
  border: '#1C2230',
  navy: '#111A2B',
  surfaceAlt: '#151A24',
  primaryTint: '#1A2148',
  pressed: '#1C2333',
};

/** Cores em uso. Definidas uma vez na abertura do app (applyTheme), antes das telas carregarem. */
export const colors = { ...light };
export let isDark = false;
export let themeMode: ThemeMode = 'system';

/** Tema salvo em versões antigas ('dark') passa a ser AMOLED. */
export function normalizeMode(v: string | null): ThemeMode {
  if (v === 'dark' || v === 'amoled') return 'amoled';
  if (v === 'light') return 'light';
  return 'system';
}

/** Escuro do celular vira AMOLED; claro vira claro. */
export function resolveMode(mode: ThemeMode): 'light' | 'amoled' {
  if (mode !== 'system') return mode;
  return Appearance.getColorScheme() === 'dark' ? 'amoled' : 'light';
}

export function applyTheme(mode: ThemeMode) {
  themeMode = mode;
  const resolved = resolveMode(mode);
  isDark = resolved === 'amoled';
  Object.assign(colors, isDark ? amoled : light);
}
