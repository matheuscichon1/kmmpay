import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as Notifications from 'expo-notifications';
import { cancelIds, requestPermission, rescheduleAll, scheduleForTransaction } from './notifications';
import { deleteAccount } from './auth';
import { parseStoredTransactions, removePin } from './security';
import { Settings, Transaction } from './types';
import { addMonths, todayISO, uid } from './utils';


const DEFAULT_SETTINGS: Settings = { notificationsEnabled: true, daysBefore: 2, hour: 9, lockEnabled: false, biometricEnabled: false };

export type TxInput = Omit<Transaction, 'id' | 'notificationIds' | 'createdAt'>;

interface Store {
  ready: boolean;
  transactions: Transaction[];
  settings: Settings;
  add: (input: TxInput, repeatMonths?: number) => Promise<void>;
  update: (id: string, input: TxInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
  togglePaid: (id: string) => Promise<void>;
  saveSettings: (s: Settings) => Promise<void>;
  wipeAll: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

/** Dados separados por usuário no aparelho. */
export function StoreProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const TX_KEY = `@kmmpay/${userId}/transactions`;
  const SETTINGS_KEY = `@kmmpay/${userId}/settings`;
  const [ready, setReady] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const txRef = useRef<Transaction[]>([]);
  const settingsRef = useRef<Settings>(DEFAULT_SETTINGS);

  const persist = useCallback(async (txs: Transaction[]) => {
    txRef.current = txs;
    setTransactions(txs);
    await AsyncStorage.setItem(TX_KEY, JSON.stringify(txs));
  }, []);

  useEffect(() => {
    (async () => {
      const [rawTx, rawS] = await Promise.all([AsyncStorage.getItem(TX_KEY), AsyncStorage.getItem(SETTINGS_KEY)]);
      let s: Settings = DEFAULT_SETTINGS;
      try {
        const p = rawS ? JSON.parse(rawS) : {};
        s = {
          notificationsEnabled: typeof p.notificationsEnabled === 'boolean' ? p.notificationsEnabled : DEFAULT_SETTINGS.notificationsEnabled,
          daysBefore: Number.isInteger(p.daysBefore) && p.daysBefore >= 0 && p.daysBefore <= 30 ? p.daysBefore : DEFAULT_SETTINGS.daysBefore,
          hour: Number.isInteger(p.hour) && p.hour >= 0 && p.hour <= 23 ? p.hour : DEFAULT_SETTINGS.hour,
          lockEnabled: p.lockEnabled === true,
          biometricEnabled: p.biometricEnabled === true,
        };
      } catch {}
      settingsRef.current = s;
      setSettings(s);
      let txs: Transaction[] = parseStoredTransactions(rawTx);
      if (s.notificationsEnabled) await requestPermission();
      try {
        txs = await rescheduleAll(txs, s);
      } catch {}
      await persist(txs);
      setReady(true);
    })();
  }, [persist, TX_KEY, SETTINGS_KEY]);

  const add = async (input: TxInput, repeatMonths = 1) => {
    const created: Transaction[] = [];
    for (let i = 0; i < Math.max(1, repeatMonths); i++) {
      const tx: Transaction = {
        ...input,
        dueDate: addMonths(input.dueDate, i),
        paid: i === 0 ? input.paid : false,
        paidDate: i === 0 ? input.paidDate : undefined,
        description: repeatMonths > 1 ? `${input.description} (${i + 1}/${repeatMonths})` : input.description,
        id: uid(),
        notificationIds: [],
        createdAt: new Date().toISOString(),
      };
      tx.notificationIds = await scheduleForTransaction(tx, settingsRef.current);
      created.push(tx);
    }
    await persist([...txRef.current, ...created]);
  };

  const update = async (id: string, input: TxInput) => {
    const old = txRef.current.find((t) => t.id === id);
    if (!old) return;
    await cancelIds(old.notificationIds);
    const tx: Transaction = { ...old, ...input };
    tx.notificationIds = await scheduleForTransaction(tx, settingsRef.current);
    await persist(txRef.current.map((t) => (t.id === id ? tx : t)));
  };

  const remove = async (id: string) => {
    const old = txRef.current.find((t) => t.id === id);
    if (old) await cancelIds(old.notificationIds);
    await persist(txRef.current.filter((t) => t.id !== id));
  };

  const togglePaid = async (id: string) => {
    const old = txRef.current.find((t) => t.id === id);
    if (!old) return;
    const paid = !old.paid;
    await update(id, { ...old, paid, paidDate: paid ? todayISO() : undefined });
  };

  const saveSettings = async (s: Settings) => {
    settingsRef.current = s;
    setSettings(s);
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    if (s.notificationsEnabled) await requestPermission();
    await persist(await rescheduleAll(txRef.current, s));
  };

  /** Direito de eliminação (LGPD art. 18, VI): apaga conta, dados, PIN, consentimento e lembretes. */
  const wipeAll = async () => {
    await deleteAccount(); // primeiro no servidor; se falhar, nada é apagado localmente
    await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
    await AsyncStorage.clear();
    await removePin();
    txRef.current = [];
    settingsRef.current = DEFAULT_SETTINGS;
    setTransactions([]);
    setSettings(DEFAULT_SETTINGS);
  };

  return (
    <Ctx.Provider value={{ ready, transactions, settings, add, update, remove, togglePaid, saveSettings, wipeAll }}>
      {children}
    </Ctx.Provider>
  );
}

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStore fora do StoreProvider');
  return c;
}
