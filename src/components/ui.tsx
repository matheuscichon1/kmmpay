import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors } from '../theme';

export const Card = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => (
  <View style={[s.card, style]}>{children}</View>
);

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; color?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={s.seg}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[s.segItem, active && { backgroundColor: o.color ?? colors.primary }]}
          >
            <Text style={[s.segText, active && { color: colors.onPrimary }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const Stepper = ({ label, onPrev, onNext }: { label: string; onPrev: () => void; onNext: () => void }) => (
  <View style={s.stepper}>
    <Pressable onPress={onPrev} hitSlop={12} style={s.stepBtn}>
      <Text style={s.stepArrow}>‹</Text>
    </Pressable>
    <Text style={s.stepLabel}>{label}</Text>
    <Pressable onPress={onNext} hitSlop={12} style={s.stepBtn}>
      <Text style={s.stepArrow}>›</Text>
    </Pressable>
  </View>
);

export const Button = ({ title, onPress, color = colors.primary, outline }: { title: string; onPress: () => void; color?: string; outline?: boolean }) => (
  <Pressable
    onPress={onPress}
    style={({ pressed }) => [
      s.btn,
      outline ? { borderColor: color, borderWidth: 1 } : { backgroundColor: color },
      pressed && { opacity: 0.7 },
    ]}
  >
    <Text style={[s.btnText, outline && { color }]}>{title}</Text>
  </Pressable>
);

const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 12 },
  seg: { flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: 10, padding: 3 },
  segItem: { flex: 1, minHeight: 40, justifyContent: 'center', paddingHorizontal: 4, borderRadius: 8, alignItems: 'center' },
  segText: { fontWeight: '600', color: colors.muted, textAlign: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  stepBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  stepArrow: { fontSize: 22, color: colors.text, marginTop: -2 },
  stepLabel: { fontSize: 17, fontWeight: '700', color: colors.text, minWidth: 140, textAlign: 'center' },
  btn: { paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  btnText: { color: colors.onPrimary, fontWeight: '700', fontSize: 16 },
});
