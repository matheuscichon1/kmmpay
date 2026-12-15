import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { isStrongPassword, login, passwordChecks, register, resetWithRecovery, validateEmail, validateName } from '../auth';
import { Logo } from '../components/Logo';
import { fieldStyles, PasswordField, PasswordRules } from '../components/PasswordField';
import { Button, Card } from '../components/ui';
import { colors } from '../theme';

type Mode = 'login' | 'register' | 'recover';

/** Cadastro, login e recuperação de senha (conta local). */
export default function Auth({ hasAccount, onAuthenticated }: { hasAccount: boolean; onAuthenticated: () => void }) {
  const [mode, setMode] = useState<Mode>(hasAccount ? 'login' : 'register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);

  const ctx = { name, email };
  const checks = passwordChecks(password, ctx);
  const clear = (k: string) => setErrors((e) => ({ ...e, [k]: '', form: '' }));

  const go = (m: Mode) => {
    setMode(m);
    setPassword('');
    setConfirm('');
    setErrors({});
  };

  const submit = async () => {
    const e: Record<string, string> = {};
    if (mode === 'register') e.name = validateName(name) ?? '';
    e.email = validateEmail(email) ?? '';
    if (mode === 'login') {
      if (!password) e.password = 'Informe sua senha.';
    } else {
      if (!isStrongPassword(password, ctx)) e.password = 'A senha não atende a todos os requisitos abaixo.';
      if (confirm !== password) e.confirm = 'As senhas não conferem.';
    }
    if (mode === 'recover' && code.replace(/[^A-Za-z0-9]/g, '').length !== 12) e.code = 'O código tem 12 caracteres, no formato XXXX-XXXX-XXXX.';
    if (Object.values(e).some(Boolean)) return setErrors(e);

    setBusy(true);
    try {
      if (mode === 'register') setRecoveryCode(await register(name, email, password));
      else if (mode === 'login') {
        const r = await login(email, password);
        if (r.ok) onAuthenticated();
        else setErrors({ form: r.error });
      } else {
        const r = await resetWithRecovery(email, code, password);
        if (r.ok) setRecoveryCode(r.newCode);
        else setErrors({ form: r.error });
      }
    } catch (err: any) {
      setErrors({ form: err?.message ?? 'Não foi possível concluir. Tente novamente.' });
    } finally {
      setBusy(false);
      setPassword(mode === 'login' ? '' : password);
    }
  };

  if (recoveryCode)
    return (
      <View style={[s.root, { justifyContent: 'center' }]}>
        <Logo height={36} style={{ alignSelf: 'center', marginBottom: 24 }} />
        <Card>
          <Text style={s.title}>Guarde seu código de recuperação</Text>
          <Text style={s.text}>
            Como seus dados ficam apenas neste aparelho, este código é a única forma de redefinir a senha se você esquecê-la. Ele é exibido somente
            agora.
          </Text>
          <Text style={s.code} selectable>{recoveryCode}</Text>
          <Button title="Copiar ou salvar código" outline onPress={() => Share.share({ message: `Código de recuperação KMM Pay: ${recoveryCode}` })} />
          <View style={{ height: 12 }} />
          <Button title="Já guardei, continuar" onPress={onAuthenticated} />
        </Card>
      </View>
    );

  const titles: Record<Mode, string> = { login: 'Entrar', register: 'Criar conta', recover: 'Redefinir senha' };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="height">
      <ScrollView contentContainerStyle={s.root} keyboardShouldPersistTaps="handled">
        <Logo height={40} style={{ alignSelf: 'center', marginBottom: 24 }} />
        <Text style={s.h1}>{titles[mode]}</Text>
        {mode === 'recover' && <Text style={s.text}>Use o código de recuperação recebido ao criar a conta.</Text>}

        {mode === 'register' && (
          <>
            <Text style={fieldStyles.label}>Nome</Text>
            <TextInput style={fieldStyles.input} value={name} onChangeText={(t) => { setName(t); clear('name'); }} maxLength={60} autoComplete="name" textContentType="name"
              onBlur={() => name && setErrors((e) => ({ ...e, name: validateName(name) ?? '' }))} />
            {!!errors.name && <Text style={s.err}>{errors.name}</Text>}
          </>
        )}

        <Text style={fieldStyles.label}>E-mail</Text>
        <TextInput style={fieldStyles.input} value={email} onChangeText={(t) => { setEmail(t); clear('email'); }} keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
          autoComplete="email" textContentType="emailAddress" maxLength={254} onBlur={() => email && setErrors((e) => ({ ...e, email: validateEmail(email) ?? '' }))} />
        {!!errors.email && <Text style={s.err}>{errors.email}</Text>}

        {mode === 'recover' && (
          <>
            <Text style={fieldStyles.label}>Código de recuperação</Text>
            <TextInput style={fieldStyles.input} value={code} onChangeText={(t) => { setCode(t.toUpperCase()); clear('code'); }} autoCapitalize="characters" maxLength={14} placeholder="XXXX-XXXX-XXXX" />
            {!!errors.code && <Text style={s.err}>{errors.code}</Text>}
          </>
        )}

        <PasswordField label={mode === 'recover' ? 'Nova senha' : 'Senha'} value={password} onChangeText={(t) => { setPassword(t); clear('password'); }} />
        {!!errors.password && <Text style={s.err}>{errors.password}</Text>}
        {mode !== 'login' && <PasswordRules password={password} checks={checks} ctx={ctx} />}

        {mode !== 'login' && (
          <>
            <PasswordField label="Confirmar senha" value={confirm} onChangeText={(t) => { setConfirm(t); clear('confirm'); }} />
            {!!errors.confirm && <Text style={s.err}>{errors.confirm}</Text>}
          </>
        )}

        {!!errors.form && <Text style={[s.err, { marginTop: 16 }]}>{errors.form}</Text>}

        <View style={{ height: 20 }} />
        {busy ? <ActivityIndicator color={colors.primary} /> : <Button title={mode === 'login' ? 'Entrar' : mode === 'register' ? 'Criar conta' : 'Redefinir senha'} onPress={submit} />}

        {mode === 'login' && (
          <Pressable onPress={() => go('recover')} style={s.linkBtn}><Text style={s.link}>Esqueci minha senha</Text></Pressable>
        )}
        {mode === 'recover' && (
          <Pressable onPress={() => go('login')} style={s.linkBtn}><Text style={s.link}>Voltar para o login</Text></Pressable>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flexGrow: 1, padding: 20, paddingTop: 56, backgroundColor: colors.bg },
  h1: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: 4 },
  title: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 8 },
  text: { color: colors.muted, lineHeight: 20 },
  code: { fontSize: 26, fontWeight: '800', letterSpacing: 2, color: colors.primary, textAlign: 'center', marginVertical: 20 },
  err: { color: colors.despesa, fontSize: 12, marginTop: 4 },
  linkBtn: { alignItems: 'center', marginTop: 16, padding: 8 },
  link: { color: colors.primary, fontWeight: '600' },
});
