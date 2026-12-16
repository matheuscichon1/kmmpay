import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View , KeyboardAvoidingView } from 'react-native';
import { changePassword, getProfile, passwordChecks } from '../auth';
import { colors } from '../theme';
import { PasswordField, PasswordRules } from './PasswordField';
import { Button } from './ui';

export default function ChangePassword({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ctx, setCtx] = useState({ name: '', email: '' });

  useEffect(() => {
    if (!visible) return;
    setCurrent(''); setNext(''); setConfirm(''); setMsg(''); setOk(false);
    getProfile().then((p) => p && setCtx({ name: p.name, email: p.email }));
  }, [visible]);

  const save = async () => {
    if (next !== confirm) return setMsg('As senhas novas não conferem.');
    setBusy(true);
    const r = await changePassword(current, next);
    setBusy(false);
    if (r.ok) setOk(true);
    else setMsg(r.error);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
<ScrollView contentContainerStyle={{ padding: 20, paddingTop: 48 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={onClose} hitSlop={10}><Text style={{ color: colors.primary, fontSize: 16 }}>Fechar</Text></Pressable>
        <Text style={s.h1}>Alterar senha</Text>
        {ok ? (
          <>
            <Text style={{ color: colors.receita, marginVertical: 16 }}>Senha alterada com sucesso.</Text>
            <Button title="Concluir" onPress={onClose} />
          </>
        ) : (
          <>
            <PasswordField label="Senha atual" value={current} onChangeText={(t) => { setCurrent(t); setMsg(''); }} />
            <PasswordField label="Nova senha" value={next} onChangeText={(t) => { setNext(t); setMsg(''); }} />
            <PasswordRules password={next} checks={passwordChecks(next, ctx)} ctx={ctx} />
            <PasswordField label="Confirmar nova senha" value={confirm} onChangeText={(t) => { setConfirm(t); setMsg(''); }} />
            {!!msg && <Text style={{ color: colors.despesa, marginTop: 12 }}>{msg}</Text>}
            <Text style={{ height: 20 }} />
            {busy ? <ActivityIndicator color={colors.primary} /> : <Button title="Salvar nova senha" onPress={save} />}
          </>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({ h1: { fontSize: 24, fontWeight: '800', color: colors.text, marginTop: 12 } });
