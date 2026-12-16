import * as Notifications from 'expo-notifications';
import React, { useEffect, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, Text, View, KeyboardAvoidingView } from 'react-native';
import { getProfile } from '../auth';
import { BackupCard } from '../components/BackupCard';
import CategoryManager from '../components/CategoryManager';
import ChangePassword from '../components/ChangePassword';
import { TextInput } from 'react-native';
import { brl, maskMoney, parseAmount } from '../utils';
import LockSetup from '../components/LockSetup';
import { Button, Card } from '../components/ui';
import { PRIVACY_POLICY, TERMS } from '../legal';
import { biometricLabel, biometricTypes, getConsent, getLockKind, LockKind, removePin } from '../security';
import { markThemeReload } from '../themeReload';
import { useStore } from '../store';
import { checkForUpdate, versionLabel } from '../ota';
import { hasExactAlarms, openBatterySettings, requestExactAlarms, scheduleTimingTest } from '../notifications';
import { colors, THEME_KEY, themeMode, ThemeMode } from '../theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { DevSettings } from 'react-native';

const DAYS = [0, 1, 2, 3, 5, 7];
const HOURS = [7, 8, 9, 10, 12, 18, 20];

export default function SettingsScreen({ onWiped, onSignOut }: { onWiped: () => void; onSignOut: () => void }) {
  const { settings, saveSettings, transactions, wipeAll, reveal } = useStore();
  const [kind, setKind] = useState<LockKind | null>(null);
  const [setupKind, setSetupKind] = useState<LockKind | null>(null);
  const [bio, setBio] = useState({ face: false, finger: false });
  const [doc, setDoc] = useState<string | null>(null);
  const [consentAt, setConsentAt] = useState('');
  const [profile, setProfile] = useState<{ name: string; email: string } | null>(null);
  const [exact, setExact] = useState(true);
  useEffect(() => { hasExactAlarms().then(setExact); }, []);
  const allowExact = async () => {
    const ok = await requestExactAlarms();
    setExact(ok);
    if (ok) await saveSettings({ ...settings }); // reagenda tudo com horário exato
  };
  const setTheme = async (m: ThemeMode) => {
    if (m === themeMode) return;
    await AsyncStorage.setItem(THEME_KEY, m);
    await markThemeReload();
    try { await Updates.reloadAsync(); } catch { DevSettings.reload(); }
  };
  const THEMES: { k: ThemeMode; label: string }[] = [
    { k: 'system', label: 'Automático' },
    { k: 'light', label: 'Claro' },
    { k: 'amoled', label: 'AMOLED' },
  ];
  const timingTest = async () => {
    if (Platform.OS === 'web') return Alert.alert('Notificações', 'Disponível apenas no celular.');
    const at = await scheduleTimingTest(60);
    Alert.alert('Teste agendado', `O aviso deve chegar às ${at.toLocaleTimeString('pt-BR')}. Pode bloquear a tela e esperar.`);
  };
  const [pwOpen, setPwOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [limitText, setLimitText] = useState('');
  const [limitErr, setLimitErr] = useState('');

  useEffect(() => {
    getLockKind().then(setKind);
    getProfile().then(setProfile);
    biometricTypes().then(setBio);
    getConsent().then((c) => c && setConsentAt(new Date(c.acceptedAt).toLocaleString('pt-BR')));
  }, []);

  const chooseLock = async (k: LockKind | 'none') => {
    if (k === 'none') {
      Alert.alert('Desativar bloqueio', 'O app abrirá sem pedir PIN, padrão ou biometria.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Desativar bloqueio', style: 'destructive', onPress: async () => {
          await removePin();
          setKind(null);
          await saveSettings({ ...settings, lockEnabled: false, biometricEnabled: false });
        } },
      ]);
    } else setSetupKind(k);
  };

  const onLockSaved = async () => {
    setKind(setupKind);
    setSetupKind(null);
    await saveSettings({ ...settings, lockEnabled: true });
  };

  // Direito de acesso e portabilidade (LGPD art. 18, II e V)
  const exportData = async () => {
    // o arquivo exportado contém CPF/CNPJ e Pix legíveis: aviso antes de compartilhar
    const go = await new Promise<boolean>((res) => Alert.alert('Exportar meus dados', 'O arquivo terá seus dados completos, incluindo CPF/CNPJ e chaves Pix sem máscara. Compartilhe apenas com destinos de confiança.', [{ text: 'Cancelar', style: 'cancel', onPress: () => res(false) }, { text: 'Exportar dados', onPress: () => res(true) }]));
    if (!go) return;
    const payload = {
      app: 'KMM Pay',
      exportedAt: new Date().toISOString(),
      settings: { ...settings },
      // portabilidade: o titular recebe os próprios dados legíveis
      transactions: await Promise.all(
        transactions.map(async ({ notificationIds, documentEnc, documentMask, pixKeyEnc, pixKeyMask, ...t }) => {
          const r = await reveal({ ...t, notificationIds, documentEnc, pixKeyEnc } as any);
          return { ...t, cpfCnpj: r.document, chavePix: r.pixKey };
        }),
      ),
    };
    await Share.share({ title: 'Meus dados - KMM Pay', message: JSON.stringify(payload, null, 2) });
  };

  // Direito de eliminação / revogação do consentimento (LGPD art. 18, VI e IX)
  const deleteAll = (revoke: boolean) =>
    Alert.alert(
      revoke ? 'Revogar consentimento' : 'Excluir todos os dados',
      `Isso exclui sua conta no servidor e apaga definitivamente ${transactions.length} ${transactions.length === 1 ? 'lançamento' : 'lançamentos'}, ajustes, PIN/padrão e lembretes deste aparelho. Não é possível desfazer.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: revoke ? 'Revogar e excluir dados' : 'Excluir todos os dados', style: 'destructive', onPress: async () => {
          try { await wipeAll(); onWiped(); } catch (e: any) { Alert.alert('Não foi possível excluir', e?.message ?? 'Tente novamente.'); }
        } },
      ],
    );

  const hasBio = bio.face || bio.finger;
  const LOCKS: { k: LockKind | 'none'; label: string }[] = [
    { k: 'none', label: 'Nenhum' },
    { k: 'pin', label: 'PIN' },
    { k: 'pattern', label: 'Padrão' },
  ];

  const testNotification = async () => {
    if (Platform.OS === 'web') return Alert.alert('Notificações', 'Disponível apenas no celular (Android/iOS).');
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Teste KMM Pay', body: 'As notificações estão funcionando!' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, channelId: 'lembretes' },
    });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
      <Text style={[s.section, { marginTop: 0 }]}>Conta</Text>
      <Card>
        <Text style={s.title}>{profile?.name}</Text>
        <Text style={s.hint}>{profile?.email}</Text>
        <Pressable style={s.link} onPress={() => setPwOpen(true)}><Text style={s.linkText}>Alterar senha</Text></Pressable>
        <Pressable style={[s.link, { borderBottomWidth: 0 }]} onPress={onSignOut}><Text style={s.linkText}>Sair da conta</Text></Pressable>
      </Card>

      <Text style={s.section}>Meu negócio (MEI)</Text>
      <Card>
        <Pressable style={s.link} onPress={() => setCatOpen(true)}><Text style={s.linkText}>Categorias de receitas e despesas</Text></Pressable>
        <Text style={[s.title, { marginTop: 14 }]}>Limite anual de faturamento</Text>
        <Text style={s.hint}>Atual: {brl(settings.meiLimit)}. Confira o valor vigente com seu contador.</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' }}>
          <TextInput placeholderTextColor={colors.muted} style={s.input} value={limitText} onChangeText={(t) => { setLimitText(maskMoney(t)); setLimitErr(''); }} keyboardType="number-pad" placeholder="81.000,00" maxLength={14} />
          <Pressable hitSlop={8} onPress={async () => {
            const v = parseAmount(limitText);
            if (v < 1000 || v > 9_999_999) return setLimitErr('Informe um valor entre R$ 1.000 e R$ 9.999.999.');
            await saveSettings({ ...settings, meiLimit: v });
            setLimitText('');
          }}><Text style={s.linkText}>Salvar limite</Text></Pressable>
        </View>
        {!!limitErr && <Text style={{ color: colors.despesa, fontSize: 12, marginTop: 4 }}>{limitErr}</Text>}
      </Card>

      <Text style={s.section}>Backup</Text>
      {profile && <BackupCard email={profile.email} />}

      <Text style={s.section}>Aplicativo</Text>
      <Card>
        <Text style={s.title}>{versionLabel()}</Text>
        <Text style={s.hint}>As atualizações chegam sozinhas, sem reinstalar o APK.</Text>
        <Pressable style={[s.link, { borderBottomWidth: 0 }]} onPress={() => checkForUpdate(false)}><Text style={s.linkText}>Buscar atualização</Text></Pressable>
      </Card>

      <Text style={s.section}>Aparência</Text>
      <Card>
        <Text style={s.title}>Tema</Text>
        <Text style={s.hint}>Automático segue o celular: claro no modo claro e AMOLED no modo escuro. AMOLED usa preto puro e economiza bateria em telas OLED.</Text>
        <View style={s.chips}>
          {THEMES.map((t) => (
            <Pressable key={t.k} onPress={() => setTheme(t.k)} style={[s.chip, themeMode === t.k && s.chipOn]}>
              <Text style={[s.chipText, themeMode === t.k && { color: colors.onPrimary }]}>{t.label}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <Text style={s.section}>Notificações</Text>
      <Card>
        <View style={s.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>Lembretes por notificação</Text>
            <Text style={s.hint}>Avisa sobre contas a pagar e a receber.</Text>
          </View>
          <Switch value={settings.notificationsEnabled} onValueChange={(v) => saveSettings({ ...settings, notificationsEnabled: v })} />
        </View>
      </Card>

      {Platform.OS === 'android' && (
        <Card>
          <Text style={s.title}>Pontualidade dos avisos</Text>
          {exact ? (
            <Text style={[s.hint, { color: colors.receita }]}>Horário exato permitido.</Text>
          ) : (
            <>
              <Text style={[s.hint, { color: colors.warn }]}>O Android pode atrasar os avisos. Permita "Alarmes e lembretes" para chegarem na hora.</Text>
              <Pressable style={s.link} onPress={allowExact}><Text style={s.linkText}>Permitir horário exato</Text></Pressable>
            </>
          )}
          <Pressable style={s.link} onPress={openBatterySettings}><Text style={s.linkText}>Liberar da economia de bateria</Text></Pressable>
          <Pressable style={[s.link, { borderBottomWidth: 0 }]} onPress={timingTest}><Text style={s.linkText}>Testar pontualidade (aviso em 1 minuto)</Text></Pressable>
        </Card>
      )}

      <Card>
        <Text style={s.title}>Avisar com antecedência</Text>
        <Text style={s.hint}>Além do aviso no dia do vencimento.</Text>
        <View style={s.chips}>
          {DAYS.map((d) => (
            <Pressable key={d} onPress={() => saveSettings({ ...settings, daysBefore: d })} style={[s.chip, settings.daysBefore === d && s.chipOn]}>
              <Text style={[s.chipText, settings.daysBefore === d && { color: colors.onPrimary }]}>{d === 0 ? 'Só no dia' : `${d} ${d === 1 ? 'dia' : 'dias'}`}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <Card>
        <Text style={s.title}>Horário do lembrete</Text>
        <View style={s.chips}>
          {HOURS.map((h) => (
            <Pressable key={h} onPress={() => saveSettings({ ...settings, hour: h })} style={[s.chip, settings.hour === h && s.chipOn]}>
              <Text style={[s.chipText, settings.hour === h && { color: colors.onPrimary }]}>{String(h).padStart(2, '0')}:00</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <Button title="Enviar notificação de teste" outline onPress={testNotification} />

      <Text style={s.section}>Segurança</Text>
      <Card>
        <Text style={s.title}>Bloqueio do app</Text>
        <Text style={s.hint}>Exigido ao abrir e após 1 minuto em segundo plano.</Text>
        <View style={s.chips}>
          {LOCKS.map(({ k, label }) => {
            const on = (kind ?? 'none') === k;
            return (
              <Pressable key={k} onPress={() => (on && k !== 'none' ? setSetupKind(k as LockKind) : !on && chooseLock(k))} style={[s.chip, on && s.chipOn]}>
                <Text style={[s.chipText, on && { color: colors.onPrimary }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        {kind && <Text style={s.hint}>Toque na opção ativa para alterar o {kind === 'pin' ? 'PIN' : 'padrão'}.</Text>}
        <View style={[s.switchRow, { marginTop: 16 }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>Entrar com rosto ou digital</Text>
            <Text style={s.hint}>
              {!hasBio ? 'Cadastre rosto ou digital nas configurações do Android.' : !kind ? 'Defina um PIN ou padrão antes (usado como alternativa).' : `Disponível: ${biometricLabel(bio)}.`}
            </Text>
          </View>
          <Switch disabled={!hasBio || !kind} value={settings.biometricEnabled && !!kind} onValueChange={(v) => saveSettings({ ...settings, biometricEnabled: v })} />
        </View>
      </Card>

      <Text style={s.section}>Privacidade (LGPD)</Text>
      <Card>
        {!!consentAt && <Text style={s.hint}>Consentimento aceito em {consentAt}.</Text>}
        <Pressable style={s.link} onPress={() => setDoc(PRIVACY_POLICY)}><Text style={s.linkText}>Ver Política de Privacidade</Text></Pressable>
        <Pressable style={s.link} onPress={() => setDoc(TERMS)}><Text style={s.linkText}>Ver Termos de Uso</Text></Pressable>
        <Pressable style={s.link} onPress={exportData}><Text style={s.linkText}>Exportar meus dados</Text></Pressable>
        <Pressable style={s.link} onPress={() => deleteAll(false)}><Text style={[s.linkText, { color: colors.despesa }]}>Excluir todos os meus dados</Text></Pressable>
        <Pressable style={[s.link, { borderBottomWidth: 0 }]} onPress={() => deleteAll(true)}><Text style={[s.linkText, { color: colors.despesa }]}>Revogar consentimento</Text></Pressable>
      </Card>

      <CategoryManager visible={catOpen} onClose={() => setCatOpen(false)} />
      <ChangePassword visible={pwOpen} onClose={() => setPwOpen(false)} />
      {setupKind && <LockSetup kind={setupKind} visible onDone={onLockSaved} onCancel={() => setSetupKind(null)} />}
      <Modal visible={!!doc} animationType="slide" onRequestClose={() => setDoc(null)}>
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 48 }}>
            <Text style={{ color: colors.text, lineHeight: 20 }}>{doc}</Text>
            <View style={{ height: 16 }} />
            <Button title="Fechar documento" onPress={() => setDoc(null)} />
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: colors.text },
  hint: { fontSize: 12, color: colors.muted, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: { paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontSize: 13 },
  section: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', marginTop: 24, marginBottom: 8 },
  link: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  input: { flex: 1, minWidth: 0, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, fontSize: 15, backgroundColor: colors.card, color: colors.text },
  linkText: { fontSize: 15, color: colors.primary, fontWeight: '600' },
});
