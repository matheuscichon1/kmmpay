import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as Notifications from 'expo-notifications';
import { cancelIds, requestPermission, rescheduleAll, scheduleForTransaction } from './notifications';
import { deleteAccount } from './auth';
import { parseStoredTransactions, removePin } from './security';
import { maskDocument, maskPixKey, normalizePixKey, onlyDigits } from './br';
import { decrypt, destroyKey, encrypt } from './crypto';
import { SensitiveInput, Settings, Transaction } from './types';
import { addMonths, todayISO, uid } from './utils';


const DEFAULT_SETTINGS: Settings = { notificationsEnabled: true, daysBefore: 2, hour: 9, lockEnabled: false, biometricEnabled: false };

export type TxInput = Omit<Transaction, 'id' | 'notificationIds' | 'createdAt' | 'documentEnc' | 'documentMask' | 'pixKeyEnc' | 'pixKeyMask'> & {
  /** undefined = manter o valor atual; '' = remover */
  sensitive?: SensitiveInput;
};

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
  /** Decifra CPF/CNPJ e chave Pix de um lançamento (para editar/exportar). */
  reveal: (tx: Transaction) => Promise<SensitiveInput>;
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

  /** Cifra os campos sensíveis; nunca grava CPF/CNPJ ou chave Pix em texto claro. */
  const sealSensitive = async (sens: SensitiveInput | undefined, prev?: Transaction): Promise<Partial<Transaction>> => {
    if (!sens) return prev ? { documentEnc: prev.documentEnc, documentMask: prev.documentMask, pixKeyType: prev.pixKeyType, pixKeyEnc: prev.pixKeyEnc, pixKeyMask: prev.pixKeyMask } : {};
    const out: Partial<Transaction> = {};
    const doc = onlyDigits(sens.document ?? '');
    if (doc) {
      out.documentEnc = await encrypt(userId, doc);
      out.documentMask = maskDocument(doc);
    }
    if (sens.pixKey?.trim() && sens.pixKeyType) {
      const k = normalizePixKey(sens.pixKeyType, sens.pixKey);
      out.pixKeyType = sens.pixKeyType;
      out.pixKeyEnc = await encrypt(userId, k);
      out.pixKeyMask = maskPixKey(sens.pixKeyType, k);
    }
    return out;
  };

  const strip = (t: Transaction): Transaction => {
    const { documentEnc, documentMask, pixKeyType, pixKeyEnc, pixKeyMask, ...rest } = t;
    return rest as Transaction;
  };

  const reveal = async (tx: Transaction): Promise<SensitiveInput> => {
    const r: SensitiveInput = {};
    try {
      if (tx.documentEnc) r.document = await decrypt(userId, tx.documentEnc);
      if (tx.pixKeyEnc) {
        r.pixKey = await decrypt(userId, tx.pixKeyEnc);
        r.pixKeyType = tx.pixKeyType;
      }
    } catch {
      // chave apagada ou dado adulterado: GCM recusa a decifragem
    }
    return r;
  };

  const add = async ({ sensitive, ...input }: TxInput, repeatMonths = 1) => {
    const sealed = await sealSensitive(sensitive);
    const created: Transaction[] = [];
    for (let i = 0; i < Math.max(1, repeatMonths); i++) {
      const tx: Transaction = {
        ...input,
        dueDate: addMonths(input.dueDate, i),
        paid: i === 0 ? input.paid : false,
        paidDate: i === 0 ? input.paidDate : undefined,
        description: repeatMonths > 1 ? `${input.description} (${i + 1}/${repeatMonths})` : input.description,
        ...sealed,
        id: uid(),
        notificationIds: [],
        createdAt: new Date().toISOString(),
      };
      tx.notificationIds = await scheduleForTransaction(tx, settingsRef.current);
      created.push(tx);
    }
    await persist([...txRef.current, ...created]);
  };

  const update = async (id: string, { sensitive, ...input }: TxInput) => {
    const old = txRef.current.find((t) => t.id === id);
    if (!old) return;
    await cancelIds(old.notificationIds);
    const tx: Transaction = { ...strip(old), ...input, ...(await sealSensitive(sensitive, old)) };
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
    await update(id, { ...strip(old), paid, paidDate: paid ? todayISO() : undefined });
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
    await destroyKey(userId); // descarte criptográfico de CPF/Pix
    txRef.current = [];
    settingsRef.current = DEFAULT_SETTINGS;
    setTransactions([]);
    setSettings(DEFAULT_SETTINGS);
  };

  return (
    <Ctx.Provider value={{ ready, transactions, settings, add, update, remove, togglePaid, saveSettings, wipeAll, reveal }}>
      {children}
    </Ctx.Provider>
  );
}

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStore fora do StoreProvider');
  return c;
}
