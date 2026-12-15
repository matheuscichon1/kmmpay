import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import BarChart from '../components/BarChart';
import { Card, Segmented, Stepper } from '../components/ui';
import { useStore } from '../store';
import { colors } from '../theme';
import { Transaction } from '../types';
import { brl, MONTHS, MONTHS_FULL } from '../utils';

type View_ = 'mensal' | 'anual';

const sum = (txs: Transaction[], type: 'receita' | 'despesa', onlyPaid = false) =>
  txs.filter((t) => t.type === type && (!onlyPaid || t.paid)).reduce((a, t) => a + t.amount, 0);

export default function Dashboard() {
  const { transactions } = useStore();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [mode, setMode] = useState<View_>('mensal');

  const yearTx = useMemo(() => transactions.filter((t) => t.dueDate.startsWith(String(year))), [transactions, year]);
  const byMonth = useMemo(
    () =>
      MONTHS.map((label, i) => {
        const key = `${year}-${String(i + 1).padStart(2, '0')}`;
        const txs = yearTx.filter((t) => t.dueDate.startsWith(key));
        return { label, txs, receita: sum(txs, 'receita'), despesa: sum(txs, 'despesa') };
      }),
    [yearTx, year],
  );

  const years = useMemo(() => {
    const set = new Set(transactions.map((t) => Number(t.dueDate.slice(0, 4))));
    set.add(year);
    return [...set].sort().slice(-6).map((y) => {
      const txs = transactions.filter((t) => t.dueDate.startsWith(String(y)));
      return { label: String(y), receita: sum(txs, 'receita'), despesa: sum(txs, 'despesa') };
    });
  }, [transactions, year]);

  const periodTx = mode === 'mensal' ? byMonth[month].txs : yearTx;
  const receita = sum(periodTx, 'receita');
  const despesa = sum(periodTx, 'despesa');
  const recebido = sum(periodTx, 'receita', true);
  const pago = sum(periodTx, 'despesa', true);

  const categories = useMemo(() => {
    const map: Record<string, number> = {};
    periodTx.filter((t) => t.type === 'despesa').forEach((t) => (map[t.category] = (map[t.category] ?? 0) + t.amount));
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [periodTx]);

  let acumulado = 0;

  return (
    <ScrollView contentContainerStyle={s.container}>
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'mensal', label: 'Mês a mês' },
          { value: 'anual', label: 'Anual' },
        ]}
      />
      <View style={{ height: 12 }} />
      {mode === 'mensal' ? (
        <Stepper
          label={`${MONTHS_FULL[month]} ${year}`}
          onPrev={() => (month === 0 ? (setMonth(11), setYear(year - 1)) : setMonth(month - 1))}
          onNext={() => (month === 11 ? (setMonth(0), setYear(year + 1)) : setMonth(month + 1))}
        />
      ) : (
        <Stepper label={String(year)} onPrev={() => setYear(year - 1)} onNext={() => setYear(year + 1)} />
      )}
      <View style={{ height: 12 }} />

      <Card style={{ backgroundColor: colors.navy, borderColor: colors.navy }}>
        <Text style={s.balanceLabel}>Saldo previsto {mode === 'mensal' ? 'do mês' : 'do ano'}</Text>
        <Text style={s.balance}>{brl(receita - despesa)}</Text>
        <Text style={s.balanceSub}>Saldo realizado: {brl(recebido - pago)}</Text>
      </Card>

      <View style={s.row}>
        <Card style={s.half}>
          <Text style={s.kLabel}>Receitas</Text>
          <Text style={[s.kValue, { color: colors.receita }]}>{brl(receita)}</Text>
          <Text style={s.kSub}>A receber: {brl(receita - recebido)}</Text>
        </Card>
        <Card style={s.half}>
          <Text style={s.kLabel}>Despesas</Text>
          <Text style={[s.kValue, { color: colors.despesa }]}>{brl(despesa)}</Text>
          <Text style={s.kSub}>A pagar: {brl(despesa - pago)}</Text>
        </Card>
      </View>

      <Card>
        <Text style={s.cardTitle}>Receitas x Despesas — {year}</Text>
        <Text style={s.hint}>Toque em um mês para ver o detalhe</Text>
        <BarChart
          data={byMonth.map((m) => ({ label: m.label.slice(0, 1), receita: m.receita, despesa: m.despesa }))}
          selected={mode === 'mensal' ? month : undefined}
          onSelect={(i) => {
            setMonth(i);
            setMode('mensal');
          }}
        />
        <View style={s.legend}>
          <View style={[s.dot, { backgroundColor: colors.receita }]} />
          <Text style={s.legendText}>Receitas</Text>
          <View style={[s.dot, { backgroundColor: colors.despesa, marginLeft: 16 }]} />
          <Text style={s.legendText}>Despesas</Text>
        </View>
      </Card>

      {mode === 'anual' && (
        <>
          <Card>
            <Text style={s.cardTitle}>Consolidado mês a mês</Text>
            <View style={[s.tr, s.th]}>
              <Text style={[s.td, { flex: 0.7 }]}>Mês</Text>
              <Text style={s.td}>Receitas</Text>
              <Text style={s.td}>Despesas</Text>
              <Text style={s.td}>Acumulado</Text>
            </View>
            {byMonth.map((m, i) => {
              acumulado += m.receita - m.despesa;
              return (
                <View key={i} style={s.tr}>
                  <Text style={[s.td, { flex: 0.7, fontWeight: '600' }]}>{m.label}</Text>
                  <Text style={[s.td, { color: colors.receita }]}>{brl(m.receita)}</Text>
                  <Text style={[s.td, { color: colors.despesa }]}>{brl(m.despesa)}</Text>
                  <Text style={[s.td, { color: acumulado >= 0 ? colors.text : colors.despesa }]}>{brl(acumulado)}</Text>
                </View>
              );
            })}
          </Card>
          <Card>
            <Text style={s.cardTitle}>Comparativo anual</Text>
            <BarChart data={years} selected={years.findIndex((y) => y.label === String(year))} onSelect={(i) => setYear(Number(years[i].label))} height={170} />
          </Card>
        </>
      )}

      <Card>
        <Text style={s.cardTitle}>Despesas por categoria</Text>
        {categories.length === 0 && <Text style={s.hint}>Nenhuma despesa neste período. Adicione uma pelo botão +.</Text>}
        {categories.map(([cat, v]) => (
          <View key={cat} style={{ marginTop: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: colors.text }}>{cat}</Text>
              <Text style={{ color: colors.muted }}>
                {brl(v)} · {((v / despesa) * 100).toFixed(0)}%
              </Text>
            </View>
            <View style={s.track}>
              <View style={[s.fill, { width: `${(v / categories[0][1]) * 100}%` }]} />
            </View>
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { padding: 16, paddingBottom: 100 },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  balanceLabel: { color: colors.primarySoft, fontSize: 13 },
  balance: { color: '#fff', fontSize: 30, fontWeight: '800', marginVertical: 4 },
  balanceSub: { color: '#DCE4FF', fontSize: 13 },
  kLabel: { color: colors.muted, fontSize: 13 },
  kValue: { fontSize: 18, fontWeight: '800', marginVertical: 4 },
  kSub: { color: colors.muted, fontSize: 12 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 4 },
  hint: { fontSize: 12, color: colors.muted, marginBottom: 8 },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 6 },
  legendText: { fontSize: 12, color: colors.muted },
  tr: { flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: colors.border },
  th: { borderBottomColor: colors.text },
  td: { flex: 1, fontSize: 11, color: colors.text, textAlign: 'right' },
  track: { height: 8, backgroundColor: '#EEF1F5', borderRadius: 4, marginTop: 4 },
  fill: { height: 8, backgroundColor: colors.despesa, borderRadius: 4 },
});
