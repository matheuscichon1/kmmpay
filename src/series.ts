// Regras de série (parcelas/repetições) e pagamento parcial — puras, testáveis.
export type Scope = 'this' | 'future' | 'all';
interface S { id: string; seriesId?: string; seriesIndex?: number; dueDate: string; description: string }

/** Ids afetados ao editar/excluir uma parcela com o escopo escolhido. */
export function scopeIds<T extends S>(txs: T[], tx: T, scope: Scope): string[] {
  if (scope === 'this' || !tx.seriesId) return [tx.id];
  const same = txs.filter((t) => t.seriesId === tx.seriesId);
  const key = (t: S) => t.seriesIndex ?? 0;
  return (scope === 'all' ? same : same.filter((t) => key(t) > key(tx) || (key(t) === key(tx) && t.dueDate >= tx.dueDate))).map((t) => t.id);
}

/** "Notebook (3/10)" → "Notebook" */
export const baseDescription = (d: string) => d.replace(/\s*\(parcial\)$/, '').replace(/\s*\(\d+\/\d+\)$/, '');

export function withSeriesLabel(base: string, idx?: number, total?: number) {
  return idx && total && total > 1 ? `${base} (${idx}/${total})` : base;
}

/** Divide um lançamento em parte quitada + restante em aberto. Retorna null se o valor for inválido. */
export function splitPartial(amount: number, paidPart: number): { paid: number; rest: number } | null {
  const a = Math.round(amount * 100), p = Math.round(paidPart * 100);
  if (!(p > 0 && p < a)) return null;
  return { paid: p / 100, rest: (a - p) / 100 };
}
