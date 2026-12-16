import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BrandStacked } from '../components/Logo';
import { Button } from '../components/ui';
import { PRIVACY_POLICY, TERMS } from '../legal';
import { colors } from '../theme';

/** Tela de consentimento LGPD exibida no primeiro acesso e a cada nova versão da política. */
export default function Consent({ onAccept }: { onAccept: () => void }) {
  const [doc, setDoc] = useState<'privacidade' | 'termos'>('privacidade');
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');

  return (
    <View style={s.root}>
      <BrandStacked size={56} style={{ alignSelf: 'flex-start', alignItems: 'flex-start', marginBottom: 16 }} />
      <Text style={s.title}>Bem-vindo ao KMM Pay</Text>
      <Text style={s.sub}>Antes de começar, leia como tratamos seus dados.</Text>
      <View style={s.tabs}>
        {(['privacidade', 'termos'] as const).map((d) => (
          <Pressable key={d} onPress={() => setDoc(d)} style={[s.tab, doc === d && s.tabOn]}>
            <Text style={[s.tabText, doc === d && { color: colors.primary }]}>{d === 'privacidade' ? 'Política de Privacidade' : 'Termos de Uso'}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView style={s.doc} contentContainerStyle={{ padding: 16 }}>
        <Text style={s.docText}>{doc === 'privacidade' ? PRIVACY_POLICY : TERMS}</Text>
      </ScrollView>
      <Pressable style={s.check} onPress={() => { setAgreed(!agreed); setError(''); }} accessibilityRole="checkbox" accessibilityState={{ checked: agreed }}>
        <View style={[s.box, agreed && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
          {agreed && <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>✓</Text>}
        </View>
        <Text style={s.checkText}>Li e concordo com a Política de Privacidade e os Termos de Uso, e autorizo o tratamento dos meus dados neste aparelho.</Text>
      </Pressable>
      {!!error && <Text style={s.error}>{error}</Text>}
      <Button title="Aceitar e continuar" onPress={() => (agreed ? onAccept() : setError('Marque a caixa acima para continuar.'))} />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: 16, paddingTop: 48 },
  title: { fontSize: 24, fontWeight: '800', color: colors.text },
  sub: { color: colors.muted, marginTop: 4, marginBottom: 12 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  tab: { paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: colors.primary },
  tabText: { fontWeight: '600', color: colors.muted },
  doc: { flex: 1, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  docText: { color: colors.text, fontSize: 13, lineHeight: 20 },
  check: { flexDirection: 'row', gap: 12, alignItems: 'center', marginVertical: 16 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  checkText: { flex: 1, color: colors.text, fontSize: 13 },
  error: { color: colors.despesa, marginBottom: 8 },
});
