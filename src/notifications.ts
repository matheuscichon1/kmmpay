import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Settings, Transaction } from './types';
import { COLORS, beforeText, dueText, overdueText } from './notifyText';
import { fromISODate } from './utils';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const CHANNEL = 'lembretes';
export const ACTION_MARK = 'marcar';

/** Botões na própria notificação ("Marcar como pago/recebido" abre o app, que pede desbloqueio). */
async function setupCategories() {
  await Notifications.setNotificationCategoryAsync('pagar', [
    { identifier: ACTION_MARK, buttonTitle: 'Marcar como pago', options: { opensAppToForeground: true } },
  ]).catch(() => {});
  await Notifications.setNotificationCategoryAsync('receber', [
    { identifier: ACTION_MARK, buttonTitle: 'Marcar como recebido', options: { opensAppToForeground: true } },
  ]).catch(() => {});
}

export async function requestPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Lembretes de contas',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#3348C8',
    });
    await setupCategories();
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

async function scheduleAt(
  date: Date,
  title: string,
  body: string,
  data: Record<string, unknown>,
  look: { color?: string; categoryIdentifier?: string } = {},
): Promise<string | null> {
  if (date.getTime() <= Date.now()) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body, data, sound: true, ...look },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
  });
}

const HORIZON_DAYS = 45;
const MAX_TX = 150;

/** Agenda os lembretes (N dias antes e no dia do vencimento) de um lançamento em aberto. */
export async function scheduleForTransaction(tx: Transaction, s: Settings): Promise<string[]> {
  if (Platform.OS === 'web' || !s.notificationsEnabled || tx.paid) return [];
  const isPagar = tx.type === 'despesa';
  const look = { color: isPagar ? COLORS.despesa : COLORS.receita, categoryIdentifier: isPagar ? 'pagar' : 'receber' };
  const ids: string[] = [];

  const due = fromISODate(tx.dueDate);
  const horizon = new Date();
  horizon.setDate(horizon.getDate() + HORIZON_DAYS);
  if (due > horizon) return []; // agendado depois, quando entrar na janela
  due.setHours(s.hour, 0, 0, 0);

  if (s.daysBefore > 0) {
    const before = new Date(due);
    before.setDate(before.getDate() - s.daysBefore);
    const n = beforeText(tx, s.daysBefore);
    const id = await scheduleAt(before, n.title, n.body, { txId: tx.id }, look);
    if (id) ids.push(id);
  }
  const n = dueText(tx);
  const id = await scheduleAt(due, n.title, n.body, { txId: tx.id }, look);
  if (id) ids.push(id);
  return ids;
}

export async function cancelIds(ids: string[]) {
  if (Platform.OS === 'web') return;
  await Promise.all(ids.map((i) => Notifications.cancelScheduledNotificationAsync(i).catch(() => {})));
}

/** Recria todas as notificações (usado ao abrir o app e ao mudar configurações). */
export async function rescheduleAll(txs: Transaction[], s: Settings): Promise<Transaction[]> {
  if (Platform.OS === 'web') return txs;
  await Notifications.cancelAllScheduledNotificationsAsync();
  // Economia de bateria e limite de 500 alarmes do Android: agenda só os próximos
  // HORIZON_DAYS dias (no máximo MAX_TX lançamentos). O resto entra quando o app for aberto de novo.
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const limit = new Date(today);
  limit.setDate(limit.getDate() + HORIZON_DAYS);
  const chosen = new Set(
    txs
      .filter((t) => !t.paid && fromISODate(t.dueDate) >= today && fromISODate(t.dueDate) <= limit)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, MAX_TX)
      .map((t) => t.id),
  );
  const out: Transaction[] = [];
  for (const tx of txs) out.push({ ...tx, notificationIds: chosen.has(tx.id) ? await scheduleForTransaction(tx, s) : [] });

  // Resumo diário de contas vencidas (amanhã no horário configurado)
  if (s.notificationsEnabled) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const overdue = txs.filter((t) => !t.paid && fromISODate(t.dueDate) < today);
    if (overdue.length) {
      const pagar = overdue.filter((t) => t.type === 'despesa').reduce((a, t) => a + t.amount, 0);
      const receber = overdue.filter((t) => t.type === 'receita').reduce((a, t) => a + t.amount, 0);
      const when = new Date();
      when.setDate(when.getDate() + 1);
      when.setHours(s.hour, 0, 0, 0);
      const n = overdueText(overdue.length, pagar, receber);
      await scheduleAt(when, n.title, n.body, { overdue: true }, { color: COLORS.alerta });
    }
  }
  return out;
}

/* ---------- Pontualidade (Android 12+) ---------- */
// Sem a permissão "Alarmes e lembretes", o Android trata o agendamento como aproximado
// e pode atrasar o aviso em vários minutos (ou horas, com o celular em repouso).

export async function hasExactAlarms(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try { return (await Notifications.getExactAlarmPermissionsAsync()).granted; } catch { return true; }
}

/** Abre a tela do sistema para permitir alarmes exatos. Retorna se ficou permitido. */
export async function requestExactAlarms(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try { return (await Notifications.requestExactAlarmPermissionsAsync()).granted; } catch { return false; }
}

/** Abre a tela de otimização de bateria, onde o usuário pode liberar o app. */
export async function openBatterySettings() {
  if (Platform.OS !== 'android') return;
  const IntentLauncher = await import('expo-intent-launcher');
  try {
    await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
  } catch {
    await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.APPLICATION_DETAILS_SETTINGS, { data: 'package:com.kmmpay.app' });
  }
}

/** Agenda um aviso de teste com horário marcado, para medir o atraso real. */
export async function scheduleTimingTest(seconds = 60): Promise<Date> {
  await requestPermission();
  const at = new Date(Date.now() + seconds * 1000);
  const hh = at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Teste de pontualidade', body: `Agendado para ${hh}. Compare com o horário em que chegou.`, sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
  });
  return at;
}
