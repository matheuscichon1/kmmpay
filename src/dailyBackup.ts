import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { isBackupEnabled, lastBackupAt, uploadBackup } from './backup';
import { openJSON } from './crypto';
import { inBackupWindow } from './backupWindow';
import { supabase } from './supabase';

/**
 * Backup diário de madrugada (por volta das 03:00).
 * O Android não permite hora exata para tarefas em segundo plano: ele acorda o app
 * de hora em hora quando convém (economia de bateria). A tarefa só envia entre
 * 03:00 e 05:59, e no máximo uma vez por dia.
 */
export const DAILY_BACKUP_TASK = 'kmmpay-daily-backup';
async function read(userId: string, slot: string) {
  const raw = await AsyncStorage.getItem(`@kmmpay/${userId}/${slot}`);
  return raw ? JSON.parse((await openJSON(userId, slot, raw)) ?? 'null') : null;
}

export async function runDailyBackup(now = new Date()) {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId || !(await isBackupEnabled(userId))) return false;
  if (!inBackupWindow(now, await lastBackupAt(userId))) return false;
  return uploadBackup(userId, {
    transactions: (await read(userId, 'transactions')) ?? [],
    categories: await read(userId, 'categories'),
    settings: (await read(userId, 'settings')) ?? {},
  });
}

TaskManager.defineTask(DAILY_BACKUP_TASK, async () => {
  try {
    await runDailyBackup();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Registra a tarefa (de hora em hora; só envia na janela das 03h). */
export async function registerDailyBackup() {
  if (await TaskManager.isTaskRegisteredAsync(DAILY_BACKUP_TASK)) return;
  await BackgroundTask.registerTaskAsync(DAILY_BACKUP_TASK, { minimumInterval: 60 });
}
