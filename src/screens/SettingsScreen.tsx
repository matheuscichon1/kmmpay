import * as Notifications from 'expo-notifications';
import React from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Button, Card } from '../components/ui';
import { useStore } from '../store';
import { colors } from '../theme';

const DAYS = [0, 1, 2, 3, 5, 7];
const HOURS = [7, 8, 9, 10, 12, 18, 20];

export default function SettingsScreen() {
  const { settings, saveSettings } = useStore();

  const testNotification = async () => {
    if (Platform.OS === 'web') return Alert.alert('Notificações', 'Disponível apenas no celular (Android/iOS).');
    await Notifications.scheduleNotificationAsync({
      content: { title: '🔔 Teste KMM Pay', body: 'As notificações estão funcionando!' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, channelId: 'lembretes' },
    });
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
      <Card>
        <View style={s.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>Lembretes por notificação</Text>
            <Text style={s.hint}>Avisa sobre contas a pagar e a receber.</Text>
          </View>
          <Switch value={settings.notificationsEnabled} onValueChange={(v) => saveSettings({ ...settings, notificationsEnabled: v })} />
        </View>
      </Card>

      <Card>
        <Text style={s.title}>Avisar com antecedência</Text>
        <Text style={s.hint}>Além do aviso no dia do vencimento.</Text>
        <View style={s.chips}>
          {DAYS.map((d) => (
            <Pressable key={d} onPress={() => saveSettings({ ...settings, daysBefore: d })} style={[s.chip, settings.daysBefore === d && s.chipOn]}>
              <Text style={[s.chipText, settings.daysBefore === d && { color: '#fff' }]}>{d === 0 ? 'Só no dia' : `${d} dia(s)`}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <Card>
        <Text style={s.title}>Horário do lembrete</Text>
        <View style={s.chips}>
          {HOURS.map((h) => (
            <Pressable key={h} onPress={() => saveSettings({ ...settings, hour: h })} style={[s.chip, settings.hour === h && s.chipOn]}>
              <Text style={[s.chipText, settings.hour === h && { color: '#fff' }]}>{String(h).padStart(2, '0')}:00</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <Button title="Enviar notificação de teste" outline onPress={testNotification} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: colors.text },
  hint: { fontSize: 12, color: colors.muted, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontSize: 13 },
});
