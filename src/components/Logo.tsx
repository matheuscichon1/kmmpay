import React from 'react';
import { Image, ImageStyle, Text, View, ViewStyle } from 'react-native';
import { colors, isDark } from '../theme';

const ratio = 2000 / 485;
const LOGO_LIGHT = require('../../assets/brand/logo-on-light.webp');
const LOGO_DARK = require('../../assets/brand/logo-on-dark.webp');
const ICON = require('../../assets/brand/icon.png');

/** Logo horizontal. Use variant="dark" sobre fundos escuros. */
export const Logo = ({ height = 32, variant, style }: { height?: number; variant?: 'light' | 'dark'; style?: ImageStyle }) => (
  <Image source={(variant ?? (isDark ? 'dark' : 'light')) === 'light' ? LOGO_LIGHT : LOGO_DARK} style={[{ height, width: height * ratio }, style]} resizeMode="contain" accessibilityLabel="KMM Tecnologia" />
);

export const LogoIcon = ({ size = 64, style }: { size?: number; style?: ImageStyle }) => (
  <Image source={ICON} style={[{ width: size, height: size, borderRadius: size * 0.22 }, style]} accessibilityLabel="KMM" />
);

const payColor = () => (isDark ? '#93A5FF' : '#3348C8');

/** Marca em linha: ícone + "KMM Pay" + "RECEITAS E DESPESAS" (topo do app). */
export const BrandInline = ({ right }: { right?: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityRole="header" accessibilityLabel="KMM Pay">
    <LogoIcon size={44} style={{ borderRadius: 12 }} />
    <View style={{ marginLeft: 12, flex: 1 }}>
      <Text style={{ fontSize: 26, fontWeight: '900', color: colors.text, letterSpacing: -0.5, lineHeight: 30 }}>
        KMM <Text style={{ color: payColor() }}>Pay</Text>
      </Text>
      <Text style={{ fontSize: 10, fontWeight: '600', color: colors.muted, letterSpacing: 2 }}>RECEITAS E DESPESAS</Text>
    </View>
    {right ? <Text style={{ fontSize: 12, fontWeight: '600', color: colors.muted }}>{right}</Text> : null}
  </View>
);

/** Marca empilhada: ícone, "KMM" e "PAY" espaçado (abertura e login). */
export const BrandStacked = ({ size = 72, style }: { size?: number; style?: ViewStyle }) => (
  <View style={[{ alignItems: 'center' }, style]} accessibilityLabel="KMM Pay">
    <LogoIcon size={size} />
    <Text style={{ fontSize: size * 0.5, fontWeight: '900', color: colors.text, marginTop: 10, letterSpacing: -0.5 }}>KMM</Text>
    <Text style={{ fontSize: size * 0.2, fontWeight: '600', color: payColor(), letterSpacing: size * 0.12, marginLeft: size * 0.12 }}>PAY</Text>
  </View>
);
