import React from 'react';
import { Image, ImageStyle } from 'react-native';
import { isDark } from '../theme';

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
