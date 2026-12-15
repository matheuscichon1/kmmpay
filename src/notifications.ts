import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Settings, Transaction } from './types';
import { brl, fromISODate } from './utils';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const CHANNEL = 'lembretes';

export async function requestPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Lembretes de contas',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

async function scheduleAt(date: Date, title: string, body: string, data: Record<string, unknown>): Promise<string | null> {
  if (date.getTime() <= Date.now()) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body, data, sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
  });
}

/** Agenda os lembretes (N dias antes e no dia do vencimento) de um lançamento em aberto. */
export async function scheduleForTransaction(tx: Transaction, s: Settings): Promise<string[]> {
  if (Platform.OS === 'web' || !s.notificationsEnabled || tx.paid) return [];
  const isPagar = tx.type === 'despesa';
  const label = isPagar ? 'Conta a pagar' : 'Conta a receber';
  const verb = isPagar ? 'pagar' : 'receber';
  const ids: string[] = [];

  const due = fromISODate(tx.dueDate);
  due.setHours(s.hour, 0, 0, 0);

  if (s.daysBefore > 0) {
    const before = new Date(due);
    before.setDate(before.getDate() - s.daysBefore);
    const id = await scheduleAt(
      before,
      `⏰ ${label} em ${s.daysBefore} dia(s)`,
      `${tx.description} — ${brl(tx.amount)} vence em ${s.daysBefore} dia(s).`,
      { txId: tx.id },
    );
    if (id) ids.push(id);
  }
  const id = await scheduleAt(
    due,
    `📅 ${label} vence hoje`,
    `Não esqueça de ${verb}: ${tx.description} — ${brl(tx.amount)}.`,
    { txId: tx.id },
  );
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
  const out: Transaction[] = [];
  for (const tx of txs) out.push({ ...tx, notificationIds: await scheduleForTransaction(tx, s) });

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
      await scheduleAt(
        when,
        `⚠️ ${overdue.length} lançamento(s) vencido(s)`,
        `A pagar: ${brl(pagar)} · A receber: ${brl(receber)}`,
        { overdue: true },
      );
    }
  }
  return out;
}
