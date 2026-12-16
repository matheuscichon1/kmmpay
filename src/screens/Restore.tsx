import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { discardCloudBackup, forgetLoginPassword, needsRestore, peekLoginPassword, restoreWithCode, restoreWithLoginPassword } from '../backup';
import { Logo } from '../components/Logo';
import { fieldStyles } from '../components/PasswordField';
import { Button } from '../components/ui';
import { colors } from '../theme';

/** Celular novo: recupera os dados do backup cifrado antes de abrir o app. */
export function RestoreGate({ userId, children }: { userId: string; children: React.ReactNode }) {
  const [state, setState] = useState<'checking' | 'ask' | 'busy' | 'done'>('checking');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    (async () => {
      if (!(await needsRestore(userId))) return setState('done');
      setState('busy');
      if (await restoreWithLoginPassword(userId)) {
        forgetLoginPassword();
        Alert.alert('Dados recuperados', 'Seus lançamentos foram restaurados do backup.');
        return setState('done');
      }
      setState('ask');
    })();
  }, [userId]);

  const useCode = async () => {
    setState('busy');
    const ok = await restoreWithCode(userId, code, peekLoginPassword() ?? undefined);
    if (ok) {
      forgetLoginPassword();
      Alert.alert('Dados recuperados', 'Seus lançamentos foram restaurados do backup.');
      return setState('done');
    }
    setMsg('Código incorreto. Confira as letras e números e tente de novo.');
    setState('ask');
  };

  const startFresh = () =>
    Alert.alert('Começar do zero?', 'O backup antigo será apagado e não poderá mais ser recuperado.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar backup e começar', style: 'destructive', onPress: async () => { await discardCloudBackup(userId); setState('done'); } },
    ]);

  if (state === 'done') return <>{children}</>;
  if (state !== 'ask')
    return (
      <View style={[s.root, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.primary} />
        <Text style={[s.text, { marginTop: 12 }]}>{state === 'busy' ? 'Recuperando seus dados…' : ''}</Text>
      </View>
    );
  return (
    <ScrollView contentContainerStyle={s.root} keyboardShouldPersistTaps="handled">
      <Logo height={30} />
      <Text style={s.h1}>Recuperar seus dados</Text>
      <Text style={s.text}>
        Encontramos um backup desta conta, mas a senha mudou desde que ele foi feito. Digite o código de recuperação que o app mostrou quando você ativou o backup.
      </Text>
      <Text style={fieldStyles.label}>Código de recuperação</Text>
      <TextInput style={fieldStyles.input} value={code} onChangeText={(t) => { setCode(t.toUpperCase()); setMsg(''); }}
        autoCapitalize="characters" autoCorrect={false} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" placeholderTextColor={colors.muted} maxLength={29} />
      {!!msg && <Text style={s.err}>{msg}</Text>}
      <View style={{ height: 20 }} />
      <Button title="Recuperar dados" onPress={useCode} />
      <View style={{ height: 12 }} />
      <Button title="Começar do zero" outline color={colors.despesa} onPress={startFresh} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flexGrow: 1, padding: 20, paddingTop: 56, backgroundColor: colors.bg },
  h1: { fontSize: 24, fontWeight: '800', color: colors.text, marginTop: 24, marginBottom: 8 },
  text: { color: colors.muted, lineHeight: 20 },
  err: { color: colors.despesa, marginTop: 8 },
});
