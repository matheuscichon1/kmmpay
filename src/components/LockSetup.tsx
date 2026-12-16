import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { isValidPattern, isValidPin, LockKind, patternToString, setSecret } from '../security';
import { colors } from '../theme';
import PatternPad from './PatternPad';
import PinPad from './PinPad';

/** Cadastro de PIN (6 dígitos) ou padrão (mín. 5 pontos), com confirmação. */
export default function LockSetup({ kind, visible, onDone, onCancel }: { kind: LockKind; visible: boolean; onDone: () => void; onCancel: () => void }) {
  const [first, setFirst] = useState('');
  const [value, setValue] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (visible) { setFirst(''); setValue(''); setMsg(''); }
  }, [visible, kind]);

  const submit = async (v: string) => {
    if (!first) {
      setFirst(v);
      setValue('');
      return;
    }
    if (v !== first) { setFirst(''); setValue(''); return setMsg(`Não conferem. Comece de novo.`); }
    await setSecret(kind, v);
    onDone();
  };

  const onPin = (v: string) => {
    setValue(v);
    setMsg('');
    if (v.length < 6) return;
    if (!first && !isValidPin(v)) { setValue(''); return setMsg('PIN muito fácil. Evite números repetidos ou em sequência.'); }
    submit(v);
  };

  const onPattern = (p: number[]) => {
    setMsg('');
    if (!first && !isValidPattern(p)) return setMsg('Ligue pelo menos 5 pontos.');
    submit(patternToString(p));
  };

  const what = kind === 'pin' ? 'PIN de 6 dígitos' : 'padrão de desbloqueio';
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={s.root}>
        <Pressable onPress={onCancel} style={s.cancel} hitSlop={10}><Text style={{ color: colors.primary, fontSize: 16 }}>Cancelar</Text></Pressable>
        <Text style={s.title}>{first ? `Confirme o ${kind === 'pin' ? 'PIN' : 'padrão'}` : `Crie um ${what}`}</Text>
        <Text style={s.msg}>{msg || ' '}</Text>
        {kind === 'pin' ? <PinPad value={value} onChange={onPin} length={6} /> : <View style={{ marginTop: 16 }}><PatternPad onComplete={onPattern} error={!!msg} /></View>}
      </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  cancel: { position: 'absolute', top: 48, left: 16 },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  msg: { color: colors.despesa, marginTop: 8, minHeight: 18, textAlign: 'center', paddingHorizontal: 24 },
});
