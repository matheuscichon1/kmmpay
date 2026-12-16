import { checkForUpdate } from './ota';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { cleanOpenedAttachments } from './attachments';
import { ACTION_MARK, hasExactAlarms, requestExactAlarms } from './notifications';
import { listenAuthLinks } from './deeplink';
import { Icon, IconName } from './components/Icon';
import { RestoreGate } from './screens/Restore';
import * as ScreenCapture from 'expo-screen-capture';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import { isFreshInteractiveLogin, isRecovering, logout, onRecoveryFinished } from './auth';
import { supabase } from './supabase';
import { BrandInline } from './components/Logo';
import TxForm from './components/TxForm';
import { getConsent, hasPin, saveConsent } from './security';
import { consumeThemeReload, setUnlockedNow } from './themeReload';
import Auth from './screens/Auth';
import Consent from './screens/Consent';
import Dashboard from './screens/Dashboard';
import Lock from './screens/Lock';
import Reminders from './screens/Reminders';
import SettingsScreen from './screens/SettingsScreen';
import Transactions from './screens/Transactions';
import { StoreProvider, useStore } from './store';
import { colors , isDark } from './theme';
import { Transaction } from './types';
import { registerDailyBackup } from './dailyBackup';

SplashScreen.preventAutoHideAsync().catch(() => {});

type Tab = 'dashboard' | 'lancamentos' | 'lembretes' | 'ajustes';
const TABS: { key: Tab; label: string; icon: IconName; title: string }[] = [
  { key: 'dashboard', label: 'Painel', icon: 'painel', title: 'Painel' },
  { key: 'lancamentos', label: 'Lançamentos', icon: 'lancamentos', title: 'Lançamentos' },
  { key: 'lembretes', label: 'Contas', icon: 'contas', title: 'Contas a pagar e receber' },
  { key: 'ajustes', label: 'Ajustes', icon: 'ajustes', title: 'Ajustes' },
];
const AUTO_LOCK_MS = 60_000; // bloqueia após 1 min em segundo plano

function Main({ onSignOut, onWiped, freshLogin }: { onSignOut: () => void; onWiped: () => void; freshLogin: boolean }) {
  const insets = useSafeAreaInsets();
  const { ready, settings, transactions, togglePaid } = useStore();
  const [locked, setLocked] = useState<boolean | null>(null); // null = ainda verificando
  const [tab, setTab] = useState<Tab>('dashboard');
  // Toque na notificação: abre Contas; botão "Marcar como pago/recebido": quita depois do desbloqueio.
  const [pendingResp, setPendingResp] = useState<Notifications.NotificationResponse | null>(null);
  useEffect(() => { cleanOpenedAttachments(); }, []);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Notifications.getLastNotificationResponseAsync().then((r) => r && setPendingResp(r)).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(setPendingResp);
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!pendingResp || !ready || locked !== false) return;
    const data = pendingResp.notification.request.content.data as { txId?: string };
    const tx = data?.txId ? transactions.find((t) => t.id === data.txId) : undefined;
    if (pendingResp.actionIdentifier === ACTION_MARK && tx && !tx.paid) togglePaid(tx.id);
    setTab('lembretes');
    Notifications.clearLastNotificationResponseAsync?.().catch(() => {});
    setPendingResp(null);
  }, [pendingResp, ready, locked, transactions, togglePaid]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const bgAt = useRef(0);
  const pinRef = useRef(false);
  const [hidden, setHidden] = useState(false); // cobre a tela fora de foco

  // Impede print, gravação de tela e prévia na lista de apps recentes (FLAG_SECURE)
  useEffect(() => {
    ScreenCapture.preventScreenCaptureAsync('kmmpay').catch(() => {});
  }, []);

  // Desbloqueio inicial: só exige PIN se o bloqueio estiver ativo e houver PIN cadastrado
  useEffect(() => {
    if (!ready) return;
    // O PIN no cofre do Android decide o bloqueio (um ajuste adulterado não o desliga)
    (async () => {
      const pin = await hasPin();
      pinRef.current = pin;
      const themeReload = await consumeThemeReload();
      setLocked(!freshLogin && !themeReload && pin);
    })();
  }, [ready]);

  // Procura atualização pelo ar depois do desbloqueio
  useEffect(() => { if (ready) registerDailyBackup().catch(() => {}); }, [ready]);
  const lockedRef = useRef(locked);
  useEffect(() => { lockedRef.current = locked; setUnlockedNow(locked === false); }, [locked]);
  useEffect(() => { if (ready && locked === false) checkForUpdate(true); }, [ready, locked]);

  // Uma vez: pede a permissão de horário exato para os lembretes não atrasarem
  const { saveSettings } = useStore();
  useEffect(() => {
    if (!ready || locked !== false || !settings.notificationsEnabled) return;
    (async () => {
      if ((await hasExactAlarms()) || (await AsyncStorage.getItem('@kmmpay/exactAsked'))) return;
      await AsyncStorage.setItem('@kmmpay/exactAsked', '1');
      Alert.alert('Lembretes na hora certa', 'Para os avisos de contas não atrasarem, permita "Alarmes e lembretes" na próxima tela.', [
        { text: 'Agora não', style: 'cancel' },
        { text: 'Permitir', onPress: async () => { if (await requestExactAlarms()) await saveSettings({ ...settings }); } },
      ]);
    })();
  }, [ready, locked]);

  // Bloqueio automático ao voltar do segundo plano
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      setHidden(st === 'background');
      if (st === 'background') {
        bgAt.current = Date.now();
        setUnlockedNow(false);
        hasPin().then((p) => (pinRef.current = p));
      }
      if (st === 'active' && bgAt.current && pinRef.current) {
        const away = Date.now() - bgAt.current;
        if (away > AUTO_LOCK_MS || away < 0) setLocked(true); // relógio voltou: bloqueia
        else if (lockedRef.current === false) setUnlockedNow(true);
      } else if (st === 'active' && lockedRef.current === false) setUnlockedNow(true);
    });
    return () => sub.remove();
  }, []);

  if (!ready || locked === null) return <View style={[s.root, { backgroundColor: colors.navy }]} />;

  if (locked) return <Lock biometric={settings.biometricEnabled} onUnlock={() => setLocked(false)} onUsePassword={onSignOut} />;

  if (hidden && pinRef.current) return <View style={[s.root, { backgroundColor: colors.navy }]} />;


  const openEdit = (tx: Transaction) => { setEditing(tx); setFormOpen(true); };
  const openNew = () => { setEditing(null); setFormOpen(true); };

  return (
    <View style={[s.root, { paddingTop: Math.max(insets.top, 24) + 8 }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={s.topbar}>
        <BrandInline right={new Date().toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '').replace(' de ', ' ')} />
      </View>
      <Text style={s.header}>{TABS.find((t) => t.key === tab)!.title}</Text>
      <View style={{ flex: 1 }}>
        {tab === 'dashboard' && <Dashboard />}
        {tab === 'lancamentos' && <Transactions onEdit={openEdit} />}
        {tab === 'lembretes' && <Reminders onEdit={openEdit} />}
        {tab === 'ajustes' && <SettingsScreen onSignOut={onSignOut} onWiped={onWiped} />}
      </View>

      {tab !== 'ajustes' && (
        <Pressable style={({ pressed }) => [s.fab, { bottom: s.fab.bottom + insets.bottom }, pressed && { opacity: 0.8 }]} onPress={openNew} accessibilityLabel="Adicionar lançamento">
          <Text style={s.fabText}>+</Text>
        </Pressable>
      )}

      <View style={[s.tabbar, { paddingBottom: 8 + insets.bottom }]}>
        {TABS.map((t) => (
          <Pressable key={t.key} style={s.tab} onPress={() => setTab(t.key)}>
            <View style={{ width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === t.key ? colors.primaryTint : 'transparent' }}>
              <Icon name={t.icon} size={22} color={tab === t.key ? colors.primary : colors.muted} />
            </View>
            <Text style={[s.tabLabel, tab === t.key && { color: colors.primary, fontWeight: '700' }]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      <TxForm visible={formOpen} editing={editing} onClose={() => setFormOpen(false)} />
    </View>
  );
}

export default function App() {
  const [consent, setConsent] = useState<boolean | null>(null);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [freshLogin, setFreshLogin] = useState(false);

  useEffect(() => {
    getConsent().then((c) => setConsent(!!c));
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => {
      if (isRecovering()) return; // aguarda a nova senha ser salva
      setFreshLogin(isFreshInteractiveLogin()); // acabou de digitar a senha: não pede PIN/biometria
      setSession(sess);
    });
    const off = onRecoveryFinished(() => supabase.auth.getSession().then(({ data }) => { setFreshLogin(isFreshInteractiveLogin()); setSession(data.session); }));
    const offLinks = listenAuthLinks();
    return () => { sub.subscription.unsubscribe(); off(); offLinks(); };
  }, []);

  useEffect(() => {
    if (consent !== null && session !== undefined) SplashScreen.hideAsync().catch(() => {});
  }, [consent, session]);

  if (consent === null || session === undefined) return <View style={[s.root, { backgroundColor: colors.navy }]} />;

  if (!consent) return <Consent onAccept={async () => { await saveConsent(); setConsent(true); }} />;

  if (!session) return <Auth />;

  const signOut = async () => {
    setFreshLogin(false);
    await logout();
  };

  return (
    <RestoreGate key={session.user.id} userId={session.user.id}>
      <StoreProvider userId={session.user.id}>
        <Main freshLogin={freshLogin} onSignOut={signOut} onWiped={() => { setFreshLogin(false); setConsent(false); setSession(null); }} />
      </StoreProvider>
    </RestoreGate>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingTop: 36 },
  topbar: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  header: { fontSize: 15, fontWeight: '700', color: colors.muted, paddingHorizontal: 16, paddingTop: 12 },
  fab: {
    position: 'absolute', right: 20, bottom: 84, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 },
  },
  fabText: { color: colors.onPrimary, fontSize: 30, marginTop: -2 },
  tabbar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card, paddingBottom: 8 },
  tab: { flex: 1, alignItems: 'center', paddingTop: 8 },
  tabLabel: { fontSize: 11, color: colors.muted, marginTop: 2 },
});
