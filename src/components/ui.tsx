import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, elevation, radius, space, touch, type } from '../theme';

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
    <View style={s.seg} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[s.segItem, active && [s.segActive, { backgroundColor: o.color ?? colors.primary }]]}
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
    <Pressable
      onPress={onPrev}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Anterior"
      style={({ pressed }) => [s.stepBtn, pressed && s.stepPressed]}
    >
      <Text style={s.stepArrow}>‹</Text>
    </Pressable>
    <Text style={s.stepLabel} accessibilityLiveRegion="polite">{label}</Text>
    <Pressable
      onPress={onNext}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Próximo"
      style={({ pressed }) => [s.stepBtn, pressed && s.stepPressed]}
    >
      <Text style={s.stepArrow}>›</Text>
    </Pressable>
  </View>
);

export const Button = ({
  title,
  onPress,
  color = colors.primary,
  outline,
  disabled,
}: {
  title: string;
  onPress: () => void;
  color?: string;
  outline?: boolean;
  disabled?: boolean;
}) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityState={{ disabled: !!disabled }}
    style={({ pressed }) => [
      s.btn,
      outline ? { borderColor: color, borderWidth: 1.5, backgroundColor: colors.surface } : { backgroundColor: color },
      pressed && s.btnPressed,
      disabled && s.btnDisabled,
    ]}
  >
    <Text style={[s.btnText, outline && { color }]}>{title}</Text>
  </Pressable>
);

const s = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: space.md,
    ...elevation.low,
  },
  seg: { flexDirection: 'row', backgroundColor: colors.subtle, borderRadius: radius.md, padding: 3 },
  segItem: { flex: 1, minHeight: touch - 6, justifyContent: 'center', borderRadius: radius.md - 2, alignItems: 'center' },
  segActive: elevation.low,
  segText: { ...type.body, fontWeight: '600', color: colors.muted },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.lg },
  stepBtn: { width: touch, height: touch, borderRadius: radius.pill, backgroundColor: colors.subtle, alignItems: 'center', justifyContent: 'center' },
  stepPressed: { backgroundColor: colors.subtlePressed },
  stepArrow: { fontSize: 24, color: colors.text, marginTop: -2 },
  stepLabel: { ...type.title, color: colors.text, minWidth: 140, textAlign: 'center' },
  btn: { minHeight: touch + 4, paddingHorizontal: space.lg, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  btnPressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  btnDisabled: { opacity: 0.45 },
  btnText: { color: colors.onPrimary, fontWeight: '700', fontSize: 16 },
});
