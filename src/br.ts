/** Validação, formatação e máscara de documentos brasileiros e chaves Pix. */

export const onlyDigits = (s: string) => s.replace(/\D/g, '');

export function isValidCPF(v: string): boolean {
  const c = onlyDigits(v);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const dv = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(c[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}

export function isValidCNPJ(v: string): boolean {
  const c = onlyDigits(v);
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
  const dv = (len: number) => {
    const w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = w.reduce((a, wi, i) => a + Number(c[i]) * wi, 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}

export const formatCPF = (v: string) => onlyDigits(v).slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
export const formatCNPJ = (v: string) =>
  onlyDigits(v).slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
/** Formata enquanto digita: até 11 dígitos como CPF, acima como CNPJ. */
export const formatDocument = (v: string) => (onlyDigits(v).length <= 11 ? formatCPF(v) : formatCNPJ(v));

export function validateDocument(v: string): string | null {
  const d = onlyDigits(v);
  if (!d) return null; // opcional
  if (d.length === 11) return isValidCPF(d) ? null : 'CPF inválido. Confira os números digitados.';
  if (d.length === 14) return isValidCNPJ(d) ? null : 'CNPJ inválido. Confira os números digitados.';
  return 'Informe um CPF (11 dígitos) ou CNPJ (14 dígitos).';
}

/** Máscara para exibição (padrão de mercado): ***.456.789-** e **.345.678/0001-** */
export function maskDocument(v: string): string {
  const d = onlyDigits(v);
  if (d.length === 11) return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
  if (d.length === 14) return `**.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-**`;
  return '***';
}

/* ---------- Chave Pix ---------- */
export type PixKeyType = 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria';
export const PIX_TYPES: { value: PixKeyType; label: string }[] = [
  { value: 'cpf', label: 'CPF' },
  { value: 'cnpj', label: 'CNPJ' },
  { value: 'email', label: 'E-mail' },
  { value: 'telefone', label: 'Telefone' },
  { value: 'aleatoria', label: 'Aleatória' },
];
const EVP = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Normaliza para o formato do DICT/Bacen. */
export function normalizePixKey(type: PixKeyType, v: string): string {
  const t = v.trim();
  if (type === 'cpf' || type === 'cnpj') return onlyDigits(t);
  if (type === 'email') return t.toLowerCase();
  if (type === 'telefone') {
    const d = onlyDigits(t);
    return '+' + (d.startsWith('55') && d.length >= 12 ? d : '55' + d);
  }
  return t.toLowerCase();
}

export function validatePixKey(type: PixKeyType, v: string): string | null {
  if (!v.trim()) return null; // opcional
  const k = normalizePixKey(type, v);
  switch (type) {
    case 'cpf': return isValidCPF(k) ? null : 'Chave Pix CPF inválida.';
    case 'cnpj': return isValidCNPJ(k) ? null : 'Chave Pix CNPJ inválida.';
    case 'email': return /^[^\s@]{1,64}@[^\s@]+\.[a-z]{2,}$/i.test(k) && k.length <= 77 ? null : 'Chave Pix e-mail inválida.';
    case 'telefone': return /^\+55[1-9]{2}9?\d{8}$/.test(k) ? null : 'Telefone inválido. Use DDD + número, ex.: (11) 91234-5678.';
    case 'aleatoria': return EVP.test(k) ? null : 'Chave aleatória inválida (formato 8-4-4-4-12).';
  }
}

export function maskPixKey(type: PixKeyType, v: string): string {
  const k = normalizePixKey(type, v);
  if (type === 'cpf' || type === 'cnpj') return maskDocument(k);
  if (type === 'email') {
    const [u, dom] = k.split('@');
    return `${u.slice(0, 2)}***@${dom}`;
  }
  if (type === 'telefone') return `+55 (${k.slice(3, 5)}) *****-${k.slice(-4)}`;
  return `${k.slice(0, 4)}…${k.slice(-4)}`;
}
