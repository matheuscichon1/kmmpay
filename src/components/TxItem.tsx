import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { Transaction } from '../types';
import { brl, daysUntil, formatDate } from '../utils';

export default function TxItem({ tx, onPress, onTogglePaid }: { tx: Transaction; onPress: () => void; onTogglePaid: () => void }) {
  const isR = tx.type === 'receita';
  const d = daysUntil(tx.dueDate);
  let status = tx.paid ? (isR ? 'Recebido' : 'Pago') : d < 0 ? `Vencido há ${-d}d` : d === 0 ? 'Vence hoje' : `Vence em ${d}d`;
  const statusColor = tx.paid ? colors.receita : d < 0 ? colors.despesa : d <= 3 ? colors.warn : colors.muted;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}>
      <Pressable onPress={onTogglePaid} hitSlop={10} style={[s.check, tx.paid && { backgroundColor: colors.receita, borderColor: colors.receita }]}>
        {tx.paid && <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>✓</Text>}
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={s.desc} numberOfLines={1}>{tx.description}</Text>
        <Text style={s.meta}>
          {tx.category} · {formatDate(tx.dueDate)} · <Text style={{ color: statusColor }}>{status}</Text>
        </Text>
        {(tx.counterparty || tx.documentMask || tx.pixKeyMask) && (
          <Text style={s.meta} numberOfLines={1}>
            {[tx.counterparty, tx.documentMask, tx.pixKeyMask && `Pix ${tx.pixKeyMask}`].filter(Boolean).join(' · ')}
          </Text>
        )}
      </View>
      <Text style={[s.amount, { color: isR ? colors.receita : colors.despesa }]}>
        {isR ? '+' : '−'} {brl(tx.amount)}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  desc: { fontSize: 15, fontWeight: '600', color: colors.text },
  meta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '700' },
});
