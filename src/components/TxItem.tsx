import React from 'react';
import * as Clipboard from 'expo-clipboard';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useStore } from '../store';
import { colors } from '../theme';
import { PAYMENT_METHODS, Transaction } from '../types';
import { brl, daysUntil, formatDate } from '../utils';

export default function TxItem({ tx, onPress, onTogglePaid }: { tx: Transaction; onPress: () => void; onTogglePaid: () => void }) {
  const { reveal } = useStore();
  const isR = tx.type === 'receita';
  const copyPix = async () => {
    try {
      const k = (await reveal(tx)).pixKey;
      if (!k) throw new Error();
      await Clipboard.setStringAsync(k);
      Alert.alert('Chave Pix copiada', `${tx.pixKeyMask}\n\nCole no app do banco. A área de transferência é limpa em 1 minuto.`);
      setTimeout(async () => { if ((await Clipboard.getStringAsync().catch(() => '')) === k) Clipboard.setStringAsync('').catch(() => {}); }, 60000);
    } catch {
      Alert.alert('Chave Pix', 'Não foi possível ler a chave deste lançamento.');
    }
  };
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
        {(tx.counterparty || tx.documentMask || tx.pixKeyMask || tx.paymentMethod || tx.attachments?.length || (tx.paid && tx.paidDate)) && (
          <Text style={s.meta} numberOfLines={1}>
            {[
              tx.paid && tx.paidDate && `${isR ? 'Recebido' : 'Pago'} em ${formatDate(tx.paidDate)}`,
              PAYMENT_METHODS.find((m) => m.value === tx.paymentMethod)?.label,
              tx.counterparty,
              tx.documentMask,
              tx.pixKeyMask && `Pix ${tx.pixKeyMask}`,
              tx.attachments?.length && `${tx.attachments.length} comprovante${tx.attachments.length > 1 ? 's' : ''}`,
            ].filter(Boolean).join(' · ')}
          </Text>
        )}
      </View>
      {tx.pixKeyEnc && !isR ? (
        <Pressable onPress={copyPix} hitSlop={8} style={({ pressed }) => [s.pix, pressed && { opacity: 0.6 }]} accessibilityLabel={`Copiar chave Pix de ${tx.description}`}>
          <Text style={s.pixText}>Copiar Pix</Text>
        </Pressable>
      ) : null}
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
  pix: { borderWidth: 1, borderColor: colors.primary, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  pixText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  amount: { fontSize: 15, fontWeight: '700' },
});
