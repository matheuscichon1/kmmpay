import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useEffect, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View , KeyboardAvoidingView } from 'react-native';
import { formatDocument, PIX_TYPES, PixKeyType, validateDocument, validatePixKey } from '../br';
import { isValidISODate, MAX_AMOUNT, MAX_DESC, sanitizeText } from '../security';
import { TxInput, useStore } from '../store';
import { colors } from '../theme';
import { Transaction, TxType } from '../types';
import { brl, formatDate, fromISODate, maskMoney, parseAmount, splitAmount, toISODate, todayISO } from '../utils';
import { Button, Segmented } from './ui';

interface Props {
  visible: boolean;
  onClose: () => void;
  editing?: Transaction | null;
  defaultType?: TxType;
}

export default function TxForm({ visible, onClose, editing, defaultType = 'despesa' }: Props) {
  const { add, update, remove, reveal, categories, addCategory, removeCategory, transactions } = useStore();
  const [newCat, setNewCat] = useState<string | null>(null);
  const [catErr, setCatErr] = useState('');
  const activeNames = (t: TxType) => categories.filter((c) => c.type === t && !c.archived).map((c) => c.name);
  const [type, setType] = useState<TxType>(defaultType);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [dueDate, setDueDate] = useState(todayISO());
  const [dateText, setDateText] = useState(formatDate(todayISO()));
  const [paid, setPaid] = useState(false);
  const [repeat, setRepeat] = useState('1');
  const [split, setSplit] = useState(true);
  const [showPicker, setShowPicker] = useState(false);
  const [error, setError] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [doc, setDoc] = useState('');
  const [pixType, setPixType] = useState<PixKeyType>('cpf');
  const [pixKey, setPixKey] = useState('');
  const [sensDirty, setSensDirty] = useState(false);
  const [fieldErr, setFieldErr] = useState<{ doc?: string; pix?: string }>({});

  useEffect(() => {
    if (!visible) return;
    const t = editing?.type ?? defaultType;
    setType(t);
    setDescription(editing?.description ?? '');
    setAmount(editing ? maskMoney(editing.amount.toFixed(2)) : '');
    setCategory(editing?.category ?? activeNames(t)[0] ?? '');
    const d = editing?.dueDate ?? todayISO();
    setDueDate(d);
    setDateText(formatDate(d));
    setPaid(editing?.paid ?? false);
    setRepeat('1');
    setSplit(true);
    setError('');
    setCounterparty(editing?.counterparty ?? '');
    setNewCat(null);
    setCatErr('');
    setDoc('');
    setPixKey('');
    setPixType(editing?.pixKeyType ?? 'cpf');
    setSensDirty(false);
    setFieldErr({});
    // decifra só ao abrir para editar; o texto claro fica apenas em memória
    if (editing && (editing.documentEnc || editing.pixKeyEnc))
      reveal(editing).then((r) => {
        setDoc(r.document ? formatDocument(r.document) : '');
        setPixKey(r.pixKey ?? '');
        if (r.pixKeyType) setPixType(r.pixKeyType);
      });
  }, [visible, editing, defaultType]);

  const onDoc = (t: string) => { setDoc(formatDocument(t)); setSensDirty(true); setFieldErr((e) => ({ ...e, doc: undefined })); };
  const onPix = (t: string) => {
    setPixKey(pixType === 'cpf' || pixType === 'cnpj' ? formatDocument(t) : t);
    setSensDirty(true);
    setFieldErr((e) => ({ ...e, pix: undefined }));
  };

  const changeType = (t: TxType) => {
    setType(t);
    if (!activeNames(t).includes(category)) setCategory(activeNames(t)[0] ?? '');
  };

  const onWebDate = (txt: string) => {
    setDateText(txt);
    const m = txt.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (m) setDueDate(`${m[3]}-${m[2]}-${m[1]}`);
  };

  const save = async () => {
    const value = parseAmount(amount);
    const desc = sanitizeText(description);
    if (!desc) return setError('Informe uma descrição para identificar o lançamento.');
    if (value <= 0) return setError('Informe um valor maior que zero, por exemplo 150,00.');
    if (!category) return setError('Escolha uma categoria. Você pode criar categorias em Ajustes › Categorias.');
    if (value > MAX_AMOUNT) return setError('Valor acima do limite permitido (R$ 999.999.999,99).');
    if (!isValidISODate(dueDate)) return setError('Informe uma data de vencimento válida, no formato DD/MM/AAAA.');
    const docErr = validateDocument(doc);
    const pixErr = validatePixKey(pixType, pixKey);
    if (docErr || pixErr) {
      setFieldErr({ doc: docErr ?? undefined, pix: pixErr ?? undefined });
      return setError('Corrija os campos destacados.');
    }
    const rep = parseInt(repeat, 10);
    if (!editing && (isNaN(rep) || rep < 1 || rep > 60)) return setError(split ? 'Parcelas devem ser entre 1 e 60.' : 'Repetição deve ser entre 1 e 60 meses.');
    if (!editing && split && rep > 1 && value / rep < 0.01) return setError('Valor pequeno demais para tantas parcelas.');
    const input: TxInput = {
      type,
      description: desc,
      amount: value,
      category,
      dueDate,
      paid,
      paidDate: paid ? editing?.paidDate ?? todayISO() : undefined,
      counterparty: sanitizeText(counterparty) || undefined,
      // undefined mantém o que já está cifrado; só reenvia se o usuário alterou
      sensitive: !editing || sensDirty ? { document: doc, pixKeyType: pixType, pixKey } : undefined,
    };
    if (editing) await update(editing.id, input);
    else await add(input, Math.min(60, Math.max(1, parseInt(repeat, 10) || 1)), split);
    onClose();
  };

  const confirmDelete = () => {
    if (!editing) return;
    const doIt = async () => {
      await remove(editing.id);
      onClose();
    };
    if (Platform.OS === 'web') return doIt();
    Alert.alert('Excluir lançamento', `Excluir "${editing.description}"? Os lembretes também serão cancelados.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir lançamento', style: 'destructive', onPress: doIt },
    ]);
  };

  const accent = type === 'receita' ? colors.receita : colors.despesa;

  const installmentHint = () => {
    const n = parseInt(repeat, 10) || 1;
    const v = parseAmount(amount);
    if (n <= 1) return 'Use 1 para lançamento único.';
    if (!split) return `Cria ${n} lançamentos de ${v > 0 ? brl(v) : 'mesmo valor'}, um por mês (1/${n} a ${n}/${n}).`;
    if (!(v > 0)) return `Divide o valor em ${n} parcelas mensais.`;
    const parts = splitAmount(v, n);
    return parts[0] === parts[n - 1]
      ? `${n}x de ${brl(parts[0])}, um por mês. Total ${brl(v)}.`
      : `1ª de ${brl(parts[0])} e ${n - 1}x de ${brl(parts[n - 1])}, um por mês. Total ${brl(v)}.`;
  };

  /** Toque longo numa categoria: remove (sem uso) ou arquiva (com lançamentos). */
  const askRemoveCat = (name: string) => {
    const cat = categories.find((c) => c.type === type && c.name === name && !c.archived);
    if (!cat) return;
    if (categories.filter((c) => c.type === type && !c.archived).length <= 1) return Alert.alert('Não é possível', 'Mantenha ao menos uma categoria.');
    const n = transactions.filter((t) => t.type === type && t.category === name).length;
    Alert.alert(n ? 'Arquivar categoria' : 'Remover categoria',
      n ? `"${name}" tem ${n} lançamento(s). Ela sai desta lista, mas o histórico continua.` : `Remover "${name}" da lista?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: n ? 'Arquivar' : 'Remover', style: 'destructive', onPress: async () => {
          await removeCategory(cat.id);
          if (category === name) setCategory(categories.find((c) => c.type === type && !c.archived && c.name !== name)?.name ?? '');
        } },
      ]);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={s.header}>
        <Pressable onPress={onClose} hitSlop={10}>
          <Text style={s.cancel}>Cancelar</Text>
        </Pressable>
        <Text style={s.title}>{editing ? 'Editar lançamento' : 'Novo lançamento'}</Text>
        <View style={{ width: 70 }} />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
<ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
        <Segmented
          value={type}
          onChange={changeType}
          options={[
            { value: 'receita', label: 'Receita', color: colors.receita },
            { value: 'despesa', label: 'Despesa', color: colors.despesa },
          ]}
        />

        <Text style={s.label}>Descrição</Text>
        <TextInput placeholderTextColor={colors.muted} style={s.input} value={description} onChangeText={(t) => { setDescription(t); setError(''); }} placeholder="Ex.: Aluguel" maxLength={MAX_DESC} />

        <Text style={s.label}>Valor (R$)</Text>
        <TextInput placeholderTextColor={colors.muted} style={s.input} value={amount} onChangeText={(t) => { setAmount(maskMoney(t)); setError(''); }} keyboardType="number-pad" placeholder="0,00" maxLength={18} />

        <Text style={s.label}>Vencimento</Text>
        {Platform.OS === 'web' ? (
          <TextInput placeholderTextColor={colors.muted} style={s.input} value={dateText} onChangeText={onWebDate} placeholder="DD/MM/AAAA" />
        ) : (
          <Pressable style={s.input} onPress={() => setShowPicker(true)}>
            <Text style={{ fontSize: 16, color: colors.text }}>{formatDate(dueDate)}</Text>
          </Pressable>
        )}
        {showPicker && Platform.OS !== 'web' && (
          <DateTimePicker
            value={fromISODate(dueDate)}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={(e, d) => {
              if (Platform.OS === 'android') setShowPicker(false);
              if (d && e.type !== 'dismissed') setDueDate(toISODate(d));
            }}
          />
        )}
        {showPicker && Platform.OS === 'ios' && <Button title="Confirmar data" outline onPress={() => setShowPicker(false)} />}

        <Text style={s.label}>Categoria</Text>
        <Text style={[s.hint, { marginTop: -2, marginBottom: 6 }]}>Toque e segure uma categoria para removê-la.</Text>
        <View style={s.chips}>
          {/* ativas + a atual (se estiver arquivada, continua visível na edição) */}
          {[...new Set([...activeNames(type), ...(editing?.type === type && editing.category ? [editing.category] : [])])].map((c) => (
            <Pressable key={c} onPress={() => setCategory(c)} onLongPress={() => askRemoveCat(c)} delayLongPress={450} style={[s.chip, category === c && { backgroundColor: accent, borderColor: accent }]}>
              <Text style={[s.chipText, category === c && { color: colors.onPrimary }]}>{c}</Text>
            </Pressable>
          ))}
          {newCat === null && (
            <Pressable onPress={() => { setNewCat(''); setCatErr(''); }} style={[s.chip, { borderStyle: 'dashed', borderColor: accent }]}>
              <Text style={[s.chipText, { color: accent, fontWeight: '700' }]}>+ Nova</Text>
            </Pressable>
          )}
        </View>
        {newCat !== null && (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' }}>
            <TextInput placeholderTextColor={colors.muted} style={[s.input, { flex: 1, minWidth: 0 }]} value={newCat} onChangeText={(t) => { setNewCat(t); setCatErr(''); }} autoFocus maxLength={40} placeholder="Nome da categoria" />
            <Pressable hitSlop={8} onPress={async () => {
              const r = await addCategory(type, newCat);
              if (!r.ok) return setCatErr(r.error);
              setCategory(newCat.trim().replace(/\s+/g, ' '));
              setNewCat(null);
            }}><Text style={{ color: colors.primary, fontWeight: '700' }}>Criar</Text></Pressable>
            <Pressable hitSlop={8} onPress={() => setNewCat(null)}><Text style={{ color: colors.muted }}>Cancelar</Text></Pressable>
          </View>
        )}
        {!!catErr && <Text style={s.fieldErr}>{catErr}</Text>}

        <Text style={s.label}>{type === 'receita' ? 'Pagador' : 'Favorecido'} (opcional)</Text>
        <TextInput placeholderTextColor={colors.muted} style={s.input} value={counterparty} onChangeText={setCounterparty} maxLength={MAX_DESC} placeholder="Nome da pessoa ou empresa" />

        <Text style={s.label}>CPF ou CNPJ (opcional)</Text>
        <TextInput placeholderTextColor={colors.muted} style={[s.input, fieldErr.doc && s.inputErr]} value={doc} onChangeText={onDoc} keyboardType="number-pad" maxLength={18}
          placeholder="000.000.000-00" autoComplete="off" importantForAutofill="no"
          onBlur={() => setFieldErr((e) => ({ ...e, doc: validateDocument(doc) ?? undefined }))} />
        {!!fieldErr.doc && <Text style={s.fieldErr}>{fieldErr.doc}</Text>}

        <Text style={s.label}>Chave Pix (opcional)</Text>
        <View style={s.chips}>
          {PIX_TYPES.map((p) => (
            <Pressable key={p.value} onPress={() => { setPixType(p.value); setPixKey(''); setSensDirty(true); setFieldErr((e) => ({ ...e, pix: undefined })); }}
              style={[s.chip, pixType === p.value && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
              <Text style={[s.chipText, pixType === p.value && { color: colors.onPrimary }]}>{p.label}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput placeholderTextColor={colors.muted} style={[s.input, { marginTop: 8 }, fieldErr.pix && s.inputErr]} value={pixKey} onChangeText={onPix} autoCapitalize="none" autoCorrect={false}
          autoComplete="off" importantForAutofill="no" maxLength={pixType === 'aleatoria' ? 36 : 77}
          keyboardType={pixType === 'cpf' || pixType === 'cnpj' ? 'number-pad' : pixType === 'telefone' ? 'phone-pad' : pixType === 'email' ? 'email-address' : 'default'}
          placeholder={{ cpf: '000.000.000-00', cnpj: '00.000.000/0000-00', email: 'nome@empresa.com', telefone: '(11) 91234-5678', aleatoria: '123e4567-e89b-...' }[pixType]}
          onBlur={() => setFieldErr((e) => ({ ...e, pix: validatePixKey(pixType, pixKey) ?? undefined }))} />
        {!!fieldErr.pix && <Text style={s.fieldErr}>{fieldErr.pix}</Text>}
        <Text style={s.hint}>CPF/CNPJ e chave Pix são criptografados (AES-256) e exibidos mascarados.</Text>

        <View style={s.switchRow}>
          <Text style={s.switchLabel}>{type === 'receita' ? 'Já recebido' : 'Já pago'}</Text>
          <Switch value={paid} onValueChange={setPaid} trackColor={{ true: accent }} />
        </View>

        {!editing && (
          <>
            <Text style={s.label}>Parcelas</Text>
            <Segmented
              value={split ? 'split' : 'repeat'}
              onChange={(v) => setSplit(v === 'split')}
              options={[
                { value: 'split', label: 'Parcelar o total', color: accent },
                { value: 'repeat', label: 'Repetir o valor', color: accent },
              ]}
            />
            <View style={{ height: 8 }} />
            <TextInput placeholderTextColor={colors.muted} style={s.input} value={repeat} onChangeText={(t) => setRepeat(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} placeholder="1" />
            <Text style={s.hint}>{installmentHint()}</Text>
          </>
        )}

        {!!error && <Text style={s.error}>{error}</Text>}

        <View style={{ height: 16 }} />
        <Button title={editing ? 'Salvar alterações' : `Adicionar ${type}`} color={accent} onPress={save} />
        {editing && (
          <View style={{ marginTop: 12 }}>
            <Button title="Excluir lançamento" color={colors.despesa} outline onPress={confirmDelete} />
          </View>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  cancel: { color: colors.primary, fontSize: 16, width: 70 },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  body: { padding: 16, paddingBottom: 160 },
  label: { fontSize: 13, fontWeight: '600', color: colors.muted, marginTop: 16, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, fontSize: 16, backgroundColor: colors.card, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  chipText: { color: colors.text, fontSize: 13 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 20 },
  switchLabel: { fontSize: 16, color: colors.text },
  hint: { fontSize: 12, color: colors.muted, marginTop: 4 },
  error: { color: colors.despesa, marginTop: 16 },
  inputErr: { borderColor: colors.despesa },
  fieldErr: { color: colors.despesa, fontSize: 12, marginTop: 4 },
});
