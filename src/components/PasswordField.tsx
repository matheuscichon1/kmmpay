import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { PasswordCheck, passwordStrength } from '../auth';
import { colors } from '../theme';

export function PasswordField({ label, ...props }: TextInputProps & { label: string }) {
  const [show, setShow] = useState(false);
  return (
    <>
      <Text style={s.label}>{label}</Text>
      <View style={s.wrap}>
        <TextInput placeholderTextColor={colors.muted}
          {...props}
          style={s.input}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={128}
          textContentType="password"
        />
        <Pressable onPress={() => setShow(!show)} hitSlop={10} accessibilityLabel={show ? 'Ocultar senha' : 'Mostrar senha'}>
          <Text style={s.toggle}>{show ? 'Ocultar' : 'Mostrar'}</Text>
        </Pressable>
      </View>
    </>
  );
}

export function PasswordRules({ password, checks, ctx }: { password: string; checks: PasswordCheck[]; ctx: object }) {
  if (!password) return null;
  const st = passwordStrength(password, ctx);
  const color = st.score === 1 ? colors.despesa : st.score === 2 ? colors.warn : colors.receita;
  return (
    <View style={{ marginTop: 8 }}>
      <View style={s.bar}>
        {[1, 2, 3].map((i) => (
          <View key={i} style={[s.seg, { backgroundColor: i <= st.score ? color : colors.border }]} />
        ))}
      </View>
      <Text style={[s.strength, { color }]}>Senha {st.label.toLowerCase()}</Text>
      {checks.map((c) => (
        <Text key={c.label} style={[s.rule, { color: c.ok ? colors.receita : colors.muted }]}>
          {c.ok ? '✓' : '○'} {c.label}
        </Text>
      ))}
    </View>
  );
}

export const fieldStyles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', color: colors.muted, marginTop: 16, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, fontSize: 16, backgroundColor: colors.card, color: colors.text },
});

const s = StyleSheet.create({
  label: fieldStyles.label,
  wrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.card, paddingRight: 12 },
  input: { flex: 1, padding: 12, fontSize: 16, color: colors.text },
  toggle: { color: colors.primary, fontWeight: '600' },
  bar: { flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 4, borderRadius: 2 },
  strength: { fontSize: 12, fontWeight: '700', marginTop: 4, marginBottom: 4 },
  rule: { fontSize: 12, marginTop: 2 },
});
