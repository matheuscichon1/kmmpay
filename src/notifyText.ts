// Textos das notificações (sem emoji: o ícone do app e a cor já identificam o aviso).
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);
const WEEK = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];

export interface NTx { type: 'receita' | 'despesa'; description: string; amount: number; dueDate: string; counterparty?: string }

function dueLabel(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${WEEK[new Date(y, m - 1, d).getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}
const who = (t: NTx) => (t.counterparty ? ` · ${t.counterparty}` : '');

export function beforeText(t: NTx, days: number) {
  const r = t.type === 'receita';
  const quando = days === 1 ? 'amanhã' : `em ${days} dias`;
  return {
    title: r ? `A receber ${quando}: ${brl(t.amount)}` : `A pagar ${quando}: ${brl(t.amount)}`,
    body: `${t.description}${who(t)} · vence ${dueLabel(t.dueDate)}`,
  };
}

export function dueText(t: NTx) {
  const r = t.type === 'receita';
  return {
    title: r ? `Recebimento hoje: ${brl(t.amount)}` : `Pagamento hoje: ${brl(t.amount)}`,
    body: `${t.description}${who(t)} · vence hoje`,
  };
}

export function overdueText(count: number, pagar: number, receber: number) {
  const parts = [pagar > 0 && `A pagar ${brl(pagar)}`, receber > 0 && `A receber ${brl(receber)}`].filter(Boolean);
  return {
    title: `${count} ${plural(count, 'conta vencida', 'contas vencidas')}`,
    body: `${parts.join(' · ')}. Abra o app para regularizar.`,
  };
}

export const COLORS = { receita: '#1E9E62', despesa: '#D64545', alerta: '#E0A100' } as const;
