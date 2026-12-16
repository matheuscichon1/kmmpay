import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import TxItem from '../components/TxItem';
import { Card, Segmented } from '../components/ui';
import { useStore } from '../store';
import { colors } from '../theme';
import { Transaction, TxType } from '../types';
import { brl, daysUntil, matchesSearch } from '../utils';

export default function Reminders({ onEdit }: { onEdit: (tx: Transaction) => void }) {
  const { transactions, togglePaid } = useStore();
  const [type, setType] = useState<TxType>('despesa');
  const [q, setQ] = useState('');

  const open = useMemo(
    () => transactions.filter((t) => !t.paid && t.type === type && matchesSearch(t, q)).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [transactions, type, q],
  );
  const groups = [
    { title: 'Vencidos', color: colors.despesa, items: open.filter((t) => daysUntil(t.dueDate) < 0) },
    { title: 'Próximos 7 dias', color: colors.warn, items: open.filter((t) => { const d = daysUntil(t.dueDate); return d >= 0 && d <= 7; }) },
    { title: 'Futuros', color: colors.muted, items: open.filter((t) => daysUntil(t.dueDate) > 7) },
  ];
  const total = (xs: Transaction[]) => xs.reduce((a, t) => a + t.amount, 0);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Buscar conta por nome, favorecido ou valor"
        placeholderTextColor={colors.muted}
        style={s.search}
        returnKeyType="search"
        accessibilityLabel="Buscar contas"
      />
      <Segmented
        value={type}
        onChange={setType}
        options={[
          { value: 'despesa', label: 'Contas a pagar', color: colors.despesa },
          { value: 'receita', label: 'Contas a receber', color: colors.receita },
        ]}
      />
      <View style={{ height: 12 }} />
      <View style={s.row}>
        {groups.map((g) => (
          <Card key={g.title} style={{ flex: 1, padding: 12 }}>
            <Text style={s.kLabel}>{g.title}</Text>
            <Text style={[s.kValue, { color: g.color }]}>{brl(total(g.items))}</Text>
          </Card>
        ))}
      </View>
      {open.length === 0 && (
        <Text style={s.empty}>
          {q.trim() ? `Nada encontrado para "${q.trim()}".` : `Nenhuma conta ${type === 'despesa' ? 'a pagar' : 'a receber'} em aberto.`} Ao cadastrar um lançamento não quitado, você recebe um lembrete
          por notificação antes e no dia do vencimento.
        </Text>
      )}
      {groups.map(
        (g) =>
          g.items.length > 0 && (
            <Card key={g.title}>
              <Text style={[s.title, { color: g.color }]}>
                {g.title} ({g.items.length})
              </Text>
              {g.items.map((t) => (
                <TxItem key={t.id} tx={t} onPress={() => onEdit(t)} onTogglePaid={() => togglePaid(t.id)} />
              ))}
            </Card>
          ),
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  search: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, color: colors.text, marginBottom: 12 },
  row: { flexDirection: 'row', gap: 8 },
  kLabel: { color: colors.muted, fontSize: 11 },
  kValue: { fontSize: 13, fontWeight: '800', marginTop: 4 },
  title: { fontSize: 15, fontWeight: '700' },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 32, paddingHorizontal: 16 },
});
