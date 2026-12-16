import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as Notifications from 'expo-notifications';
import { cancelIds, requestPermission, rescheduleAll, scheduleForTransaction } from './notifications';
import { deleteAccount } from './auth';
import { parseStoredTransactions, removePin } from './security';
import { maskDocument, maskPixKey, normalizePixKey, onlyDigits } from './br';
import { deleteCloudBackup, scheduleBackup, uploadBackup } from './backup';
import { baseDescription, Scope, scopeIds, splitPartial, withSeriesLabel } from './series';
import { deleteAttachments, wipeAttachments } from './attachments';
import { decrypt, destroyKey, encrypt, openJSON, sealJSON } from './crypto';
import { sanitizeText } from './security';
import { Category, DEFAULT_CATEGORIES, MAX_CATEGORY_NAME, SensitiveInput, Settings, Transaction, TxType } from './types';
import { addMonths, todayISO, uid, splitAmount } from './utils';


const DEFAULT_SETTINGS: Settings = { notificationsEnabled: true, daysBefore: 2, hour: 9, lockEnabled: false, biometricEnabled: false, meiLimit: 81000 };

const seedCategories = (): Category[] =>
  (['receita', 'despesa'] as TxType[]).flatMap((type) => DEFAULT_CATEGORIES[type].map((name) => ({ id: uid(), name, type })));

function parseCategories(raw: string | null): Category[] | null {
  try {
    const arr = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(arr)) return null;
    return arr.filter(
      (c) => c && typeof c.id === 'string' && (c.type === 'receita' || c.type === 'despesa') && typeof c.name === 'string' && c.name.trim() && c.name.length <= MAX_CATEGORY_NAME,
    );
  } catch {
    return null;
  }
}

export type CategoryResult = { ok: true } | { ok: false; error: string };

export type TxInput = Omit<Transaction, 'id' | 'notificationIds' | 'createdAt' | 'documentEnc' | 'documentMask' | 'pixKeyEnc' | 'pixKeyMask'> & {
  /** undefined = manter o valor atual; '' = remover */
  sensitive?: SensitiveInput;
};

interface Store {
  ready: boolean;
  transactions: Transaction[];
  settings: Settings;
  add: (input: TxInput, repeatMonths?: number, split?: boolean) => Promise<void>;
  update: (id: string, input: TxInput) => Promise<void>;
  /** Aplica campos comuns (descrição base, valor, categoria, favorecido, forma) a outras parcelas da série. */
  updateSeries: (id: string, input: TxInput, scope: Scope) => Promise<void>;
  remove: (id: string, scope?: Scope) => Promise<void>;
  togglePaid: (id: string, paidDate?: string) => Promise<void>;
  /** Registra um pagamento parcial: cria a parte quitada e deixa o restante em aberto. */
  payPartial: (id: string, value: number, paidDate: string) => Promise<boolean>;
  saveSettings: (s: Settings) => Promise<void>;
  wipeAll: () => Promise<void>;
  /** Decifra CPF/CNPJ e chave Pix de um lançamento (para editar/exportar). */
  reveal: (tx: Transaction) => Promise<SensitiveInput>;
  categories: Category[];
  addCategory: (type: TxType, name: string) => Promise<CategoryResult>;
  renameCategory: (id: string, name: string) => Promise<CategoryResult>;
  /** Exclui se não houver lançamentos; se houver, arquiva. */
  removeCategory: (id: string) => Promise<'deleted' | 'archived'>;
  restoreCategory: (id: string) => Promise<void>;
  userId: string;
  backupNow: () => Promise<boolean>;
}

const Ctx = createContext<Store | null>(null);

/** Dados separados por usuário no aparelho. */
export function StoreProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const TX_KEY = `@kmmpay/${userId}/transactions`;
  const SETTINGS_KEY = `@kmmpay/${userId}/settings`;
  const CAT_KEY = `@kmmpay/${userId}/categories`;
  const [categories, setCategories] = useState<Category[]>([]);
  const catRef = useRef<Category[]>([]);
  const txRef = useRef<Transaction[]>([]);
  const settingsRef = useRef<Settings>(DEFAULT_SETTINGS);
  // Backup na nuvem (cifrado) poucos segundos depois de qualquer alteração
  const backupSoon = () =>
    scheduleBackup(userId, () => ({ transactions: txRef.current, categories: catRef.current, settings: settingsRef.current }));
  const persistCats = async (cats: Category[]) => {
    catRef.current = cats;
    setCategories(cats);
    await AsyncStorage.setItem(CAT_KEY, await sealJSON(userId, 'categories', cats));
    backupSoon();
  };
  const [ready, setReady] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  const persist = useCallback(async (txs: Transaction[]) => {
    txRef.current = txs;
    setTransactions(txs);
    await AsyncStorage.setItem(TX_KEY, await sealJSON(userId, 'transactions', txs));
    backupSoon();
  }, []);

  useEffect(() => {
    (async () => {
      // Abre cada registro cifrado. Se algum não decifrar (adulterado ou chave perdida),
      // guarda o original à parte e segue vazio, sem travar o app.
      const open = async (k: string, slot: string) => {
        const raw = await AsyncStorage.getItem(k);
        try {
          return await openJSON(userId, slot, raw);
        } catch {
          if (raw) await AsyncStorage.setItem(`${k}.ilegivel`, raw);
          return null;
        }
      };
      const [rawTx, rawS, rawC] = await Promise.all([open(TX_KEY, 'transactions'), open(SETTINGS_KEY, 'settings'), open(CAT_KEY, 'categories')]);
      let s: Settings = DEFAULT_SETTINGS;
      try {
        const p = rawS ? JSON.parse(rawS) : {};
        s = {
          notificationsEnabled: typeof p.notificationsEnabled === 'boolean' ? p.notificationsEnabled : DEFAULT_SETTINGS.notificationsEnabled,
          daysBefore: Number.isInteger(p.daysBefore) && p.daysBefore >= 0 && p.daysBefore <= 30 ? p.daysBefore : DEFAULT_SETTINGS.daysBefore,
          hour: Number.isInteger(p.hour) && p.hour >= 0 && p.hour <= 23 ? p.hour : DEFAULT_SETTINGS.hour,
          lockEnabled: p.lockEnabled === true,
          biometricEnabled: p.biometricEnabled === true,
          meiLimit: typeof p.meiLimit === 'number' && p.meiLimit > 0 && p.meiLimit < 10_000_000 ? p.meiLimit : DEFAULT_SETTINGS.meiLimit,
        };
      } catch {}
      settingsRef.current = s;
      setSettings(s);
      await AsyncStorage.setItem(SETTINGS_KEY, await sealJSON(userId, 'settings', s)); // regrava cifrado
      let txs: Transaction[] = parseStoredTransactions(rawTx);
      let cats = parseCategories(rawC) ?? seedCategories();
      // categorias usadas em lançamentos antigos que não estão no cadastro passam a existir
      for (const t of txs)
        if (!cats.some((c) => c.type === t.type && c.name === t.category)) cats = [...cats, { id: uid(), name: t.category, type: t.type }];
      await persistCats(cats);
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

  const add = async ({ sensitive, ...input }: TxInput, repeatMonths = 1, split = false) => {
    const sealed = await sealSensitive(sensitive);
    const created: Transaction[] = [];
    const n = Math.max(1, repeatMonths);
    const amounts = split ? splitAmount(input.amount, n) : Array(n).fill(input.amount);
    const seriesId = n > 1 ? uid() : undefined;
    for (let i = 0; i < n; i++) {
      const tx: Transaction = {
        ...input,
        amount: amounts[i],
        dueDate: addMonths(input.dueDate, i),
        paid: i === 0 ? input.paid : false,
        paidDate: i === 0 ? input.paidDate : undefined,
        description: withSeriesLabel(input.description, i + 1, n),
        attachments: i === 0 ? input.attachments : undefined,
        ...(seriesId ? { seriesId, seriesIndex: i + 1, seriesTotal: n } : {}),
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

  const updateSeries = async (id: string, { sensitive, ...input }: TxInput, scope: Scope) => {
    const tx = txRef.current.find((t) => t.id === id);
    if (!tx) return;
    const ids = new Set(scopeIds(txRef.current, tx, scope));
    const base = baseDescription(input.description);
    const next: Transaction[] = [];
    for (const t of txRef.current) {
      if (!ids.has(t.id)) { next.push(t); continue; }
      await cancelIds(t.notificationIds);
      const own = t.id === id;
      const n: Transaction = {
        ...strip(t),
        ...(own ? input : {}),
        description: withSeriesLabel(base, t.seriesIndex, t.seriesTotal),
        amount: input.amount,
        category: input.category,
        counterparty: input.counterparty,
        paymentMethod: input.paymentMethod,
        type: input.type,
        ...(await sealSensitive(sensitive, t)),
      };
      n.notificationIds = await scheduleForTransaction(n, settingsRef.current);
      next.push(n);
    }
    await persist(next);
  };

  const remove = async (id: string, scope: Scope = 'this') => {
    const tx = txRef.current.find((t) => t.id === id);
    if (!tx) return;
    const ids = new Set(scopeIds(txRef.current, tx, scope));
    for (const t of txRef.current.filter((x) => ids.has(x.id))) {
      await cancelIds(t.notificationIds);
      if (t.attachments?.length) await deleteAttachments(t.attachments).catch(() => {});
    }
    await persist(txRef.current.filter((t) => !ids.has(t.id)));
  };

  const togglePaid = async (id: string, paidDate?: string) => {
    const old = txRef.current.find((t) => t.id === id);
    if (!old) return;
    const paid = !old.paid;
    await update(id, { ...strip(old), paid, paidDate: paid ? paidDate ?? todayISO() : undefined });
  };

  const payPartial = async (id: string, value: number, paidDate: string) => {
    const old = txRef.current.find((t) => t.id === id);
    const parts = old && splitPartial(old.amount, value);
    if (!old || !parts) return false;
    await cancelIds(old.notificationIds);
    const rest: Transaction = { ...old, amount: parts.rest, notificationIds: [] };
    rest.notificationIds = await scheduleForTransaction(rest, settingsRef.current);
    const done: Transaction = {
      ...old,
      id: uid(),
      amount: parts.paid,
      paid: true,
      paidDate,
      description: `${old.description} (parcial)`,
      attachments: undefined,
      seriesId: undefined,
      seriesIndex: undefined,
      seriesTotal: undefined,
      notificationIds: [],
      createdAt: new Date().toISOString(),
    };
    await persist([...txRef.current.map((t) => (t.id === id ? rest : t)), done]);
    return true;
  };

  const saveSettings = async (s: Settings) => {
    settingsRef.current = s;
    setSettings(s);
    await AsyncStorage.setItem(SETTINGS_KEY, await sealJSON(userId, 'settings', s));
    backupSoon();
    if (s.notificationsEnabled) await requestPermission();
    await persist(await rescheduleAll(txRef.current, s));
  };

  const backupNow = () => uploadBackup(userId, { transactions: txRef.current, categories: catRef.current, settings: settingsRef.current });

  /** Direito de eliminação (LGPD art. 18, VI): apaga conta, dados, PIN, consentimento e lembretes. */
  const wipeAll = async () => {
    await deleteCloudBackup(userId).catch(() => {});
    await deleteAccount(); // primeiro no servidor; se falhar, nada é apagado localmente
    await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
    await wipeAttachments();
    await AsyncStorage.clear();
    await removePin();
    await destroyKey(userId); // descarte criptográfico de CPF/Pix
    txRef.current = [];
    settingsRef.current = DEFAULT_SETTINGS;
    setTransactions([]);
    setSettings(DEFAULT_SETTINGS);
  };

  /* ---------- Categorias ---------- */
  const nameTaken = (type: TxType, name: string, exceptId?: string) =>
    catRef.current.some((c) => c.type === type && c.id !== exceptId && c.name.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'));

  const checkName = (type: TxType, raw: string, exceptId?: string): { name: string } | { error: string } => {
    const name = sanitizeText(raw, MAX_CATEGORY_NAME).replace(/\s+/g, ' ');
    if (name.length < 2) return { error: 'Informe um nome com pelo menos 2 caracteres.' };
    if (nameTaken(type, name, exceptId)) return { error: `Já existe a categoria "${name}" em ${type === 'receita' ? 'receitas' : 'despesas'}.` };
    return { name };
  };

  const addCategory = async (type: TxType, raw: string): Promise<CategoryResult> => {
    const r = checkName(type, raw);
    if ('error' in r) return { ok: false, error: r.error };
    await persistCats([...catRef.current, { id: uid(), name: r.name, type }]);
    return { ok: true };
  };

  const renameCategory = async (id: string, raw: string): Promise<CategoryResult> => {
    const cat = catRef.current.find((c) => c.id === id);
    if (!cat) return { ok: false, error: 'Categoria não encontrada.' };
    const r = checkName(cat.type, raw, id);
    if ('error' in r) return { ok: false, error: r.error };
    await persistCats(catRef.current.map((c) => (c.id === id ? { ...c, name: r.name } : c)));
    // lançamentos acompanham o novo nome
    await persist(txRef.current.map((t) => (t.type === cat.type && t.category === cat.name ? { ...t, category: r.name } : t)));
    return { ok: true };
  };

  const removeCategory = async (id: string): Promise<'deleted' | 'archived'> => {
    const cat = catRef.current.find((c) => c.id === id);
    if (!cat) return 'deleted';
    const used = txRef.current.some((t) => t.type === cat.type && t.category === cat.name);
    if (used) {
      await persistCats(catRef.current.map((c) => (c.id === id ? { ...c, archived: true } : c)));
      return 'archived';
    }
    await persistCats(catRef.current.filter((c) => c.id !== id));
    return 'deleted';
  };

  const restoreCategory = async (id: string) => {
    await persistCats(catRef.current.map((c) => (c.id === id ? { ...c, archived: false } : c)));
  };

  return (
    <Ctx.Provider value={{ ready, transactions, settings, add, update, updateSeries, remove, togglePaid, payPartial, saveSettings, wipeAll, reveal, categories, addCategory, renameCategory, removeCategory, restoreCategory, userId, backupNow }}>
      {children}
    </Ctx.Provider>
  );
}

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStore fora do StoreProvider');
  return c;
}
