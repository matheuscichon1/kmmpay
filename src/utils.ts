export const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
export const MONTHS_FULL = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export const brl = (v: number) =>
  'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Valor inteiro sem "R$", para tabelas estreitas: 12.345 */
export const num0 = (v: number) => (v < 0 ? '-' : '') + Math.round(Math.abs(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export const brlShort = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1_000_000) return (v / 1_000_000).toFixed(1).replace('.', ',') + 'M';
  if (a >= 1_000) return (v / 1_000).toFixed(1).replace('.', ',') + 'k';
  return v.toFixed(0);
};

/** Aceita "1.234,56", "1.150", "1234,5", "1234.56", "1234" (padrão brasileiro primeiro). */
export function parseAmount(s: string): number {
  const clean = s.replace(/[^\d,.]/g, '');
  let normalized: string;
  if (clean.includes(',')) normalized = clean.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(clean)) normalized = clean.replace(/\./g, ''); // "1.150" = mil cento e cinquenta
  else normalized = clean;
  const n = parseFloat(normalized);
  return isNaN(n) ? 0 : Math.round(n * 100) / 100;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISODate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const formatDate = (s: string) => {
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
};
export const todayISO = () => toISODate(new Date());

export function addMonths(iso: string, n: number): string {
  const d = fromISODate(iso);
  const day = d.getDate();
  const r = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
  r.setDate(Math.min(day, last));
  return toISODate(r);
}

export const daysUntil = (iso: string) =>
  Math.round((fromISODate(iso).getTime() - fromISODate(todayISO()).getTime()) / 86_400_000);

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Máscara de dinheiro enquanto digita: só dígitos, os dois últimos são centavos. "115000" → "1.150,00". */
export function maskMoney(s: string): string {
  const digits = s.replace(/\D/g, '').replace(/^0+/, '').slice(0, 13);
  if (!digits) return '';
  const p = digits.padStart(3, '0');
  const int = p.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${int},${p.slice(-2)}`;
}

/** Divide um total em n parcelas em centavos; a sobra vai para as primeiras. 100,00 em 3x → 33,34 + 33,33 + 33,33. */
export function splitAmount(total: number, n: number): number[] {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  const rest = cents - base * n;
  return Array.from({ length: n }, (_, i) => (base + (i < rest ? 1 : 0)) / 100);
}

/** Busca sem acento e sem maiúsculas em descrição, favorecido, categoria, CPF/CNPJ mascarado e valor. */
export function normalizeSearch(x: string) {
  return x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
export function matchesSearch(t: { description: string; counterparty?: string; category: string; documentMask?: string; amount: number }, q: string) {
  const n = normalizeSearch(q);
  if (!n) return true;
  const money = t.amount.toFixed(2).replace('.', ',');
  const moneyThousands = t.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const hay = normalizeSearch([t.description, t.counterparty ?? '', t.category, t.documentMask ?? '', money, moneyThousands].join(' '));
  return n.split(/\s+/).every((w) => hay.includes(w));
}
