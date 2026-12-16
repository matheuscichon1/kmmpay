import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { enableBackup, isBackupEnabled, lastBackupAt } from '../backup';
import { useStore } from '../store';
import { colors } from '../theme';
import { PasswordField } from './PasswordField';
import { Button, Card } from './ui';

/** Ajustes › Backup na nuvem: ativar, ver o último envio e enviar agora. */
export function BackupCard({ email }: { email: string }) {
  const { userId, backupNow } = useStore();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [last, setLast] = useState(0);
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');

  const refresh = async () => {
    setEnabled(await isBackupEnabled(userId));
    setLast(await lastBackupAt(userId));
  };
  useEffect(() => { refresh(); }, [userId]);

  const activate = async () => {
    if (!pw) return setErr('Digite sua senha.');
    setBusy(true);
    const r = await enableBackup(userId, email, pw);
    setPw('');
    if (!r.ok) { setBusy(false); return setErr(r.error); }
    await backupNow();
    setBusy(false);
    setCode(r.code);
    refresh();
  };

  const sendNow = async () => {
    setBusy(true);
    const ok = await backupNow();
    setBusy(false);
    refresh();
    Alert.alert(ok ? 'Backup feito' : 'Backup não enviado', ok ? 'Seus dados estão salvos na nuvem, cifrados.' : 'Verifique a internet e tente de novo.');
  };

  return (
    <Card>
      <Text style={s.title}>Backup na nuvem</Text>
      <Text style={s.hint}>
        Seus dados vão cifrados: só você consegue abrir, nem o servidor lê. Ao instalar em outro celular, basta entrar com e-mail e senha.
      </Text>
      {enabled === null ? (
        <ActivityIndicator style={{ marginTop: 10 }} color={colors.primary} />
      ) : enabled ? (
        <>
          <Text style={[s.hint, { marginTop: 8 }]}>
            Ativo. {last ? `Último backup: ${new Date(last).toLocaleString('pt-BR')}.` : 'Ainda sem envio neste celular.'} Ele é refeito sozinho após cada alteração.
          </Text>
          <Pressable style={s.link} onPress={sendNow} disabled={busy}><Text style={s.linkText}>{busy ? 'Enviando…' : 'Fazer backup agora'}</Text></Pressable>
        </>
      ) : (
        <Pressable style={s.link} onPress={() => { setErr(''); setOpen(true); }}><Text style={s.linkText}>Ativar backup na nuvem</Text></Pressable>
      )}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => { if (!busy && !code) setOpen(false); }}>
        <View style={s.backdrop}>
          <View style={s.sheet}>
            {code ? (
              <>
                <Text style={s.h}>Guarde seu código de recuperação</Text>
                <Text style={s.code} selectable={false}>{code}</Text>
                <Text style={s.hint}>
                  Anote em papel ou num lugar seguro. Ele só aparece agora. Você vai precisar dele se trocar a senha pelo "Esqueci minha senha" e depois instalar o app em outro celular.
                </Text>
                <View style={{ height: 16 }} />
                <Button title="Já anotei" onPress={() => { setCode(''); setOpen(false); }} />
              </>
            ) : (
              <>
                <Text style={s.h}>Ativar backup</Text>
                <Text style={s.hint}>Confirme sua senha. Ela protege a chave dos seus dados.</Text>
                <PasswordField label="Senha" value={pw} onChangeText={(t) => { setPw(t); setErr(''); }} />
                {!!err && <Text style={s.err}>{err}</Text>}
                <View style={{ height: 16 }} />
                {busy ? <ActivityIndicator color={colors.primary} /> : <Button title="Ativar" onPress={activate} />}
                <View style={{ height: 8 }} />
                {!busy && <Button title="Cancelar" outline onPress={() => setOpen(false)} />}
              </>
            )}
          </View>
        </View>
      </Modal>
    </Card>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 15, fontWeight: '700', color: colors.text },
  hint: { fontSize: 12, color: colors.muted, marginTop: 2, lineHeight: 17 },
  link: { paddingVertical: 12 },
  linkText: { color: colors.primary, fontWeight: '600' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  sheet: { backgroundColor: colors.card, borderRadius: 16, padding: 20 },
  h: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 6 },
  code: { fontSize: 20, fontWeight: '800', color: colors.text, letterSpacing: 1, textAlign: 'center', marginVertical: 16, fontVariant: ['tabular-nums'] },
  err: { color: colors.despesa, marginTop: 8 },
});
