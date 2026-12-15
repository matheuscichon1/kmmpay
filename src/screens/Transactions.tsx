import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import TxItem from '../components/TxItem';
import { Segmented, Stepper } from '../components/ui';
import { useStore } from '../store';
import { colors } from '../theme';
import { Transaction } from '../types';
import { brl, MONTHS_FULL } from '../utils';

type Filter = 'todos' | 'receita' | 'despesa';

export default function Transactions({ onEdit }: { onEdit: (tx: Transaction) => void }) {
  const { transactions, togglePaid } = useStore();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [filter, setFilter] = useState<Filter>('todos');

  const key = `${year}-${String(month + 1).padStart(2, '0')}`;
  const list = useMemo(
    () =>
      transactions
        .filter((t) => t.dueDate.startsWith(key) && (filter === 'todos' || t.type === filter))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [transactions, key, filter],
  );
  const total = list.reduce((a, t) => a + (t.type === 'receita' ? t.amount : -t.amount), 0);

  return (
    <View style={{ flex: 1 }}>
      <View style={s.top}>
        <Stepper
          label={`${MONTHS_FULL[month]} ${year}`}
          onPrev={() => (month === 0 ? (setMonth(11), setYear(year - 1)) : setMonth(month - 1))}
          onNext={() => (month === 11 ? (setMonth(0), setYear(year + 1)) : setMonth(month + 1))}
        />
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
        <Text style={s.total}>
          {list.length} lançamento(s) · Saldo: <Text style={{ color: total >= 0 ? colors.receita : colors.despesa }}>{brl(total)}</Text>
        </Text>
      </View>
      <FlatList
        data={list}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 100 }}
        renderItem={({ item }) => <TxItem tx={item} onPress={() => onEdit(item)} onTogglePaid={() => togglePaid(item.id)} />}
        ListEmptyComponent={<Text style={s.empty}>Nenhum lançamento neste mês. Toque em + para cadastrar uma receita ou despesa.</Text>}
      />
    </View>
  );
}

const s = StyleSheet.create({
  top: { padding: 16, paddingBottom: 4 },
  total: { marginTop: 12, color: colors.muted, fontSize: 13 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 48, paddingHorizontal: 24 },
});
