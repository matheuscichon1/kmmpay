import { Icon } from '../components/Icon';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { BrandStacked } from '../components/Logo';
import PatternPad from '../components/PatternPad';
import PinPad from '../components/PinPad';
import { authenticateBiometric, biometricLabel, biometricTypes, getLockKind, LockKind, patternToString, removePin, verifySecret } from '../security';
import { colors } from '../theme';

/** Tela de desbloqueio: PIN ou padrão, com atalho para rosto/digital. */
export default function Lock({ onUnlock, biometric, onUsePassword }: { onUnlock: () => void; biometric: boolean; onUsePassword: () => void }) {
  const [kind, setKind] = useState<LockKind | null>(null);
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');
  const [bio, setBio] = useState<{ face: boolean; finger: boolean }>({ face: false, finger: false });
  const bioOk = biometric && (bio.face || bio.finger);

  const tryBio = async () => {
    if (await authenticateBiometric()) onUnlock();
  };

  useEffect(() => {
    (async () => {
      setKind(await getLockKind());
      const t = await biometricTypes();
      setBio(t);
      if (biometric && (t.face || t.finger)) tryBio();
    })();
  }, []);

  const check = async (value: string) => {
    const r = await verifySecret(value);
    if (r.ok) return onUnlock();
    if (r.mustUsePassword) {
      await removePin();
      Alert.alert('Acesso bloqueado', 'Muitas tentativas erradas. Entre com seu e-mail e senha e cadastre um novo PIN ou padrão.');
      return onUsePassword();
    }
    if (r.lockedMs) setMsg(`Muitas tentativas. Tente novamente em ${Math.ceil(r.lockedMs / 60000)} min.`);
    else setMsg(`${kind === 'pattern' ? 'Padrão' : 'PIN'} incorreto. ${r.remaining} tentativa(s) restante(s).`);
  };

  const onPin = async (v: string) => {
    setPin(v);
    setMsg('');
    if (v.length < 6) return;
    setPin('');
    await check(v);
  };

  return (
    <View style={s.root}>
      <BrandStacked size={72} />
      <Text style={s.title}>{kind === 'pattern' ? 'Desenhe seu padrão' : 'Digite seu PIN'}</Text>
      <Text style={s.msg}>{msg || ' '}</Text>
      {kind === 'pattern' ? (
        <View style={{ marginTop: 16 }}>
          <PatternPad error={!!msg} onComplete={(p) => { setMsg(''); check(patternToString(p)); }} />
        </View>
      ) : (
        kind === 'pin' && <PinPad value={pin} onChange={onPin} length={6} onBiometric={bioOk ? tryBio : undefined} />
      )}
      {bioOk && kind === 'pattern' && (
        <Pressable onPress={tryBio} style={s.bioBtn}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name={bio.face ? 'rosto' : 'digital'} size={20} color={colors.primary} />
            <Text style={s.bioText}>Entrar com {biometricLabel(bio)}</Text>
          </View>
        </Pressable>
      )}
      <Pressable onPress={onUsePassword} style={{ marginTop: 20, padding: 8 }}>
        <Text style={{ color: colors.muted }}>Entrar com e-mail e senha</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: colors.text, marginTop: 12 },
  msg: { color: colors.despesa, marginTop: 8, minHeight: 18, textAlign: 'center', paddingHorizontal: 24 },
  bioBtn: { marginTop: 24, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 24, borderWidth: 1, borderColor: colors.primary },
  bioText: { color: colors.primary, fontWeight: '700' },
});
