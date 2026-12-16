import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import TxItem from '../components/TxItem';
import { Segmented, Stepper } from '../components/ui';
import { useStore } from '../store';
import { colors } from '../theme';
import { Transaction } from '../types';
import { brl, matchesSearch, MONTHS_FULL } from '../utils';

type Filter = 'todos' | 'receita' | 'despesa';
type Status = 'pendentes' | 'quitados' | 'todos';
// Pendentes primeiro (receitas antes de despesas), depois os quitados; dentro de cada grupo, por vencimento.
const rank = (t: Transaction) => (t.paid ? 2 : t.type === 'receita' ? 0 : 1);

export default function Transactions({ onEdit }: { onEdit: (tx: Transaction) => void }) {
  const { transactions, togglePaid } = useStore();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [filter, setFilter] = useState<Filter>('todos');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<Status>('pendentes');
  const searching = q.trim().length > 0;

  const key = `${year}-${String(month + 1).padStart(2, '0')}`;
  const list = useMemo(
    () =>
      transactions
        .filter((t) => (searching ? matchesSearch(t, q) : t.dueDate.startsWith(key)) && (filter === 'todos' || t.type === filter) && (status === 'todos' || (status === 'pendentes' ? !t.paid : t.paid)))
        .sort((a, b) => rank(a) - rank(b) || (searching ? b.dueDate.localeCompare(a.dueDate) : a.dueDate.localeCompare(b.dueDate))),
    [transactions, key, filter, q, searching, status],
  );
  const total = list.reduce((a, t) => a + (t.type === 'receita' ? t.amount : -t.amount), 0);

  return (
    <View style={{ flex: 1 }}>
      <View style={s.top}>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Buscar por descrição, favorecido, categoria ou valor"
          placeholderTextColor={colors.muted}
          style={s.search}
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel="Buscar lançamentos"
        />
        {searching ? (
          <Text style={s.hint}>Buscando em todos os meses · <Text style={{ color: colors.primary, fontWeight: '700' }} onPress={() => setQ('')}>Limpar</Text></Text>
        ) : (
        <Stepper
          label={`${MONTHS_FULL[month]} ${year}`}
          onPrev={() => (month === 0 ? (setMonth(11), setYear(year - 1)) : setMonth(month - 1))}
          onNext={() => (month === 11 ? (setMonth(0), setYear(year + 1)) : setMonth(month + 1))}
        />
        )}
        <View style={{ height: 12 }} />
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'todos', label: 'Todos' },
            { value: 'receita', label: 'Receitas', color: colors.receita },
            { value: 'despesa', label: 'Despesas', color: colors.despesa },
          ]}
        />
        <View style={{ height: 8 }} />
        <Segmented
          value={status}
          onChange={setStatus}
          options={[
            { value: 'pendentes', label: 'Em aberto' },
            { value: 'quitados', label: 'Quitados' },
            { value: 'todos', label: 'Todos' },
          ]}
        />
        <Text style={s.total}>
          {list.length} {list.length === 1 ? 'lançamento' : 'lançamentos'} · Saldo: <Text style={{ color: total >= 0 ? colors.receita : colors.despesa }}>{brl(total)}</Text>
        </Text>
      </View>
      <FlatList
        data={list}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}
        renderItem={({ item }) => <TxItem tx={item} onPress={() => onEdit(item)} onTogglePaid={() => togglePaid(item.id)} />}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListEmptyComponent={<Text style={s.empty}>{searching ? `Nada encontrado para "${q.trim()}".` : 'Nenhum lançamento neste mês. Toque em + para cadastrar uma receita ou despesa.'}</Text>}
      />
    </View>
  );
}

const s = StyleSheet.create({
  top: { padding: 16, paddingBottom: 4 },
  search: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, color: colors.text, marginBottom: 12 },
  hint: { color: colors.muted, fontSize: 13, textAlign: 'center', paddingVertical: 8 },
  total: { marginTop: 12, color: colors.muted, fontSize: 13 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 48, paddingHorizontal: 24 },
});
