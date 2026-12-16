import { Icon } from './Icon';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'];

export default function PinPad({ value, onChange, length = 6, onBiometric }: { value: string; onChange: (v: string) => void; length?: number; onBiometric?: () => void }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={s.dots}>
        {Array.from({ length }).map((_, i) => (
          <View key={i} style={[s.dot, i < value.length && { backgroundColor: colors.primary, borderColor: colors.primary }]} />
        ))}
      </View>
      <View style={s.grid}>
        {KEYS.map((k) => {
          if (k === 'bio' && !onBiometric) return <View key={k} style={s.key} />;
          const label = k;
          return (
            <Pressable
              key={k}
              accessibilityLabel={k === 'del' ? 'Apagar' : k === 'bio' ? 'Usar biometria' : k}
              style={({ pressed }) => [s.key, pressed && { backgroundColor: colors.pressed }]}
              onPress={() => (k === 'del' ? onChange(value.slice(0, -1)) : k === 'bio' ? onBiometric?.() : value.length < length && onChange(value + k))}
            >
              {k === 'del' ? <Icon name="apagar" size={26} color={colors.text} /> : k === 'bio' ? <Icon name="digital" size={26} color={colors.primary} /> : <Text style={s.keyText}>{label}</Text>}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  dots: { flexDirection: 'row', gap: 14, marginVertical: 24 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', width: 270, justifyContent: 'center' },
  key: { width: 76, height: 64, margin: 6, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 26, color: colors.text },
});
