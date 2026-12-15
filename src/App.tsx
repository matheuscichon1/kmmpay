import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import TxForm from './components/TxForm';
import Dashboard from './screens/Dashboard';
import Reminders from './screens/Reminders';
import SettingsScreen from './screens/SettingsScreen';
import Transactions from './screens/Transactions';
import { StoreProvider, useStore } from './store';
import { colors } from './theme';
import { Transaction } from './types';

type Tab = 'dashboard' | 'lancamentos' | 'lembretes' | 'ajustes';
const TABS: { key: Tab; label: string; icon: string; title: string }[] = [
  { key: 'dashboard', label: 'Painel', icon: '📊', title: 'Dashboard' },
  { key: 'lancamentos', label: 'Lançamentos', icon: '📋', title: 'Lançamentos' },
  { key: 'lembretes', label: 'Contas', icon: '🔔', title: 'Contas a pagar e receber' },
  { key: 'ajustes', label: 'Ajustes', icon: '⚙️', title: 'Ajustes' },
];

function Main() {
  const { ready } = useStore();
  const [tab, setTab] = useState<Tab>('dashboard');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);

  const openEdit = (tx: Transaction) => {
    setEditing(tx);
    setFormOpen(true);
  };
  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };

  if (!ready)
    return (
      <View style={[s.root, { justifyContent: 'center' }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );

  return (
    <SafeAreaView style={s.root}>
      <StatusBar style="dark" />
      <Text style={s.header}>{TABS.find((t) => t.key === tab)!.title}</Text>
      <View style={{ flex: 1 }}>
        {tab === 'dashboard' && <Dashboard />}
        {tab === 'lancamentos' && <Transactions onEdit={openEdit} />}
        {tab === 'lembretes' && <Reminders onEdit={openEdit} />}
        {tab === 'ajustes' && <SettingsScreen />}
      </View>

      {tab !== 'ajustes' && (
        <Pressable style={({ pressed }) => [s.fab, pressed && { opacity: 0.8 }]} onPress={openNew} accessibilityLabel="Adicionar lançamento">
          <Text style={s.fabText}>+</Text>
        </Pressable>
      )}

      <View style={s.tabbar}>
        {TABS.map((t) => (
          <Pressable key={t.key} style={s.tab} onPress={() => setTab(t.key)}>
            <Text style={{ fontSize: 20, opacity: tab === t.key ? 1 : 0.5 }}>{t.icon}</Text>
            <Text style={[s.tabLabel, tab === t.key && { color: colors.primary, fontWeight: '700' }]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      <TxForm visible={formOpen} editing={editing} onClose={() => setFormOpen(false)} />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Main />
    </StoreProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingTop: 36 },
  header: { fontSize: 24, fontWeight: '800', color: colors.text, paddingHorizontal: 16, paddingTop: 8 },
  fab: {
    position: 'absolute', right: 20, bottom: 84, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 },
  },
  fabText: { color: '#fff', fontSize: 30, marginTop: -2 },
  tabbar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: '#fff', paddingBottom: 8 },
  tab: { flex: 1, alignItems: 'center', paddingTop: 8 },
  tabLabel: { fontSize: 11, color: colors.muted, marginTop: 2 },
});
