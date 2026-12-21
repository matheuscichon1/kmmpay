// Paleta baseada na identidade visual KMM Tecnologia.
// Tokens semânticos (cor, espaço, raio, tipo, sombra): use-os em vez de valores soltos.
export const colors = {
  bg: '#F4F6FA',
  card: '#FFFFFF',
  surface: '#FFFFFF', // campos e superfícies elevadas
  subtle: '#E9EDF3', // trilhos, segmentados, botões neutros
  subtlePressed: '#DDE3EC',
  track: '#EEF1F5',
  border: '#E3E8EF',
  borderStrong: '#C9D2DE',
  text: '#16202D', // azul-marinho da marca
  muted: '#5F6B80', // cinza-azulado de "TECNOLOGIA"
  onPrimary: '#FFFFFF',
  onPrimaryMuted: '#DCE4FF',
  primary: '#3348C8', // azul do check
  primarySoft: '#93A5FF', // lilás-azulado do check (fundo escuro)
  primaryTint: '#E8EEFF',
  navy: '#16202D',
  receita: '#1E9E6A',
  despesa: '#D94848',
  despesaOnDark: '#FF9C9C',
  warn: '#E08A00',
  shadow: '#0B1220',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 6, md: 10, lg: 14, pill: 999 } as const;

export const type = {
  caption: { fontSize: 12, lineHeight: 16 },
  small: { fontSize: 13, lineHeight: 18 },
  body: { fontSize: 15, lineHeight: 21 },
  input: { fontSize: 16, lineHeight: 22 },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '700' as const },
  display: { fontSize: 30, lineHeight: 36, fontWeight: '800' as const },
};

// Alvo mínimo de toque (WCAG 2.5.5 / diretrizes iOS e Android).
export const touch = 44;

export const elevation = {
  low: { shadowColor: colors.shadow, shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  high: { shadowColor: colors.shadow, shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
};
