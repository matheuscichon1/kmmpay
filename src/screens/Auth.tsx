import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  cancelLinkRecovery, finishLinkRecovery, isLinkRecoveryPending, isStrongPassword, onLinkRecovery, login, OTP_LENGTH, passwordChecks, requestPasswordReset, RESEND_COOLDOWN_S,
  resendSignUpCode, resetPassword, signUp, validateEmail, validateName, validateOtp,
} from '../auth';
import { Logo } from '../components/Logo';
import { fieldStyles, PasswordField, PasswordRules } from '../components/PasswordField';
import { Button } from '../components/ui';
import { colors } from '../theme';

type Mode = 'login' | 'register' | 'confirm' | 'forgot' | 'reset' | 'newpass';

/** Cadastro, confirmação de e-mail, login e redefinição de senha pelo link enviado ao e-mail. */
export default function Auth() {
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // Link de redefinição tocado no e-mail: pede só a nova senha
  useEffect(() => {
    const open = () => { setMode('newpass'); setPassword(''); setConfirm(''); setErrors({}); setInfo('Link validado. Crie sua nova senha.'); };
    if (isLinkRecoveryPending()) open();
    return onLinkRecovery(open);
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const ctx = { name, email };
  const clear = (k: string) => setErrors((e) => ({ ...e, [k]: '', form: '' }));
  const go = (m: Mode, message = '') => {
    setMode(m);
    setPassword('');
    setConfirm('');
    setCode('');
    setErrors({});
    setInfo(message);
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    const e: Record<string, string> = {};
    if (mode === 'register') e.name = validateName(name) ?? '';
    e.email = validateEmail(email) ?? '';
    if (mode === 'login' && !password) e.password = 'Informe sua senha.';
    if (mode === 'register' || mode === 'reset' || mode === 'newpass') {
      if (!isStrongPassword(password, ctx)) e.password = 'A senha não atende a todos os requisitos abaixo.';
      if (confirm !== password) e.confirm = 'As senhas não conferem.';
    }
    if (mode === 'reset') e.code = validateOtp(code) ?? '';
    if (Object.values(e).some(Boolean)) return setErrors(e);

    run(async () => {
      if (mode === 'login') {
        const r = await login(email, password);
        if (r.ok) return; // a sessão abre o app
        if (r.code === 'email_not_confirmed') {
          await resendSignUpCode(email);
          setCooldown(RESEND_COOLDOWN_S);
          return go('confirm', `Enviamos um link de confirmação para ${email}.`);
        }
        setPassword('');
        setErrors({ form: r.error });
      } else if (mode === 'register') {
        const r = await signUp(name, email, password);
        if (!r.ok) return setErrors({ form: r.error });
        if (r.needsConfirmation) {
          setCooldown(RESEND_COOLDOWN_S);
          go('confirm', `Enviamos um link de confirmação para ${email}.`);
        }
      } else if (mode === 'confirm') {
        go('login', 'Se já tocou no link do e-mail, entre com seu e-mail e senha.');
      } else if (mode === 'forgot') {
        if (cooldown > 0) return;
        const r = await requestPasswordReset(email);
        if (!r.ok) return setErrors({ form: r.error });
        setCooldown(RESEND_COOLDOWN_S);
        setInfo(`Se houver uma conta para ${email}, enviamos um link para criar uma nova senha. Abra o e-mail neste celular e toque no link.`);
      } else if (mode === 'newpass') {
        const r = await finishLinkRecovery(password);
        if (!r.ok) setErrors({ form: r.error });
      } else if (mode === 'reset') {
        const r = await resetPassword(email, code, password);
        if (!r.ok) setErrors({ form: r.error });
      }
    });
  };

  const resend = () =>
    run(async () => {
      const r = mode === 'confirm' ? await resendSignUpCode(email) : await requestPasswordReset(email);
      if (!r.ok) return setErrors({ form: r.error });
      setCooldown(RESEND_COOLDOWN_S);
      setInfo(`Novo e-mail enviado para ${email}.`);
    });

  const titles: Record<Mode, string> = {
    login: 'Entrar',
    register: 'Criar conta',
    confirm: 'Confirme seu e-mail',
    forgot: 'Esqueci minha senha',
    reset: 'Criar nova senha',
    newpass: 'Criar nova senha',
  };
  const cta: Record<Mode, string> = {
    login: 'Entrar',
    register: 'Criar conta',
    confirm: 'Já confirmei, entrar',
    forgot: 'Enviar link por e-mail',
    reset: 'Salvar nova senha',
    newpass: 'Salvar nova senha',
  };
  const showEmail = mode !== 'confirm' && mode !== 'reset' && mode !== 'newpass';

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <ScrollView contentContainerStyle={s.root} keyboardShouldPersistTaps="handled">
        <Logo height={40} style={{ alignSelf: 'center', marginBottom: 24 }} />
        <Text style={s.h1}>{titles[mode]}</Text>
        {mode === 'forgot' && <Text style={s.text}>Informe o e-mail da conta. Enviaremos um link para você criar uma nova senha.</Text>}
        {!!info && <Text style={s.info}>{info}</Text>}

        {mode === 'register' && (
          <>
            <Text style={fieldStyles.label}>Nome</Text>
            <TextInput placeholderTextColor={colors.muted} style={fieldStyles.input} value={name} onChangeText={(t) => { setName(t); clear('name'); }} maxLength={60} autoComplete="name"
              onBlur={() => name && setErrors((e) => ({ ...e, name: validateName(name) ?? '' }))} />
            {!!errors.name && <Text style={s.err}>{errors.name}</Text>}
          </>
        )}

        {showEmail && (
          <>
            <Text style={fieldStyles.label}>E-mail</Text>
            <TextInput placeholderTextColor={colors.muted} style={fieldStyles.input} value={email} onChangeText={(t) => { setEmail(t); clear('email'); }} keyboardType="email-address" autoCapitalize="none"
              autoCorrect={false} autoComplete="email" maxLength={254} onBlur={() => email && setErrors((e) => ({ ...e, email: validateEmail(email) ?? '' }))} />
            {!!errors.email && <Text style={s.err}>{errors.email}</Text>}
          </>
        )}

        {mode === 'confirm' && (
          <>
            <Text style={s.text}>Abra o e-mail neste celular e toque no link de confirmação. O app abre sozinho e ativa sua conta.</Text>
            <Pressable disabled={cooldown > 0 || busy} onPress={resend} style={{ marginTop: 10 }}>
              <Text style={[s.link, cooldown > 0 && { color: colors.muted }]}>
                {cooldown > 0 ? `Reenviar e-mail em ${cooldown}s` : 'Reenviar e-mail'}
              </Text>
            </Pressable>
          </>
        )}
        {mode === 'forgot' && cooldown > 0 && (
          <Text style={[s.text, { marginTop: 8 }]}>Pode reenviar em {cooldown}s.</Text>
        )}
        {mode === 'reset' && (
          <>
            <Text style={fieldStyles.label}>Código recebido por e-mail</Text>
            <TextInput placeholderTextColor={colors.muted} style={[fieldStyles.input, s.otp]} value={code} onChangeText={(t) => { setCode(t.replace(/\D/g, '')); clear('code'); }}
              keyboardType="number-pad" maxLength={OTP_LENGTH} autoComplete="one-time-code" textContentType="oneTimeCode" placeholder={'•'.repeat(OTP_LENGTH)} />
            {!!errors.code && <Text style={s.err}>{errors.code}</Text>}
            <Pressable disabled={cooldown > 0 || busy} onPress={resend} style={{ marginTop: 10 }}>
              <Text style={[s.link, cooldown > 0 && { color: colors.muted }]}>
                {cooldown > 0 ? `Reenviar código em ${cooldown}s` : 'Reenviar código'}
              </Text>
            </Pressable>
          </>
        )}

        {(mode === 'login' || mode === 'register' || mode === 'reset' || mode === 'newpass') && (
          <>
            <PasswordField label={mode === 'reset' || mode === 'newpass' ? 'Nova senha' : 'Senha'} value={password} onChangeText={(t) => { setPassword(t); clear('password'); }} />
            {!!errors.password && <Text style={s.err}>{errors.password}</Text>}
          </>
        )}
        {(mode === 'register' || mode === 'reset' || mode === 'newpass') && (
          <>
            <PasswordRules password={password} checks={passwordChecks(password, ctx)} ctx={ctx} />
            <PasswordField label="Confirmar senha" value={confirm} onChangeText={(t) => { setConfirm(t); clear('confirm'); }} />
            {!!errors.confirm && <Text style={s.err}>{errors.confirm}</Text>}
          </>
        )}

        {!!errors.form && <Text style={[s.err, { marginTop: 16 }]}>{errors.form}</Text>}

        <View style={{ height: 20 }} />
        {busy ? <ActivityIndicator color={colors.primary} /> : <Button title={cta[mode]} onPress={submit} />}

        <View style={{ marginTop: 16, alignItems: 'center', gap: 4 }}>
          {mode === 'login' && (
            <>
              <Pressable onPress={() => go('forgot')} style={s.linkBtn}><Text style={s.link}>Esqueci minha senha</Text></Pressable>
              <Pressable onPress={() => go('register')} style={s.linkBtn}><Text style={s.link}>Não tem conta? Criar conta</Text></Pressable>
            </>
          )}
          {mode !== 'login' && (
            <Pressable onPress={() => { if (mode === 'newpass') cancelLinkRecovery(); go('login'); }} style={s.linkBtn}><Text style={s.link}>Voltar para o login</Text></Pressable>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flexGrow: 1, padding: 20, paddingTop: 56, backgroundColor: colors.bg },
  h1: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: 4 },
  text: { color: colors.muted, lineHeight: 20 },
  info: { color: colors.primary, marginTop: 8, lineHeight: 20 },
  otp: { fontSize: 24, letterSpacing: 8, textAlign: 'center', fontWeight: '700' },
  err: { color: colors.despesa, fontSize: 12, marginTop: 4 },
  linkBtn: { padding: 6 },
  link: { color: colors.primary, fontWeight: '600' },
});
