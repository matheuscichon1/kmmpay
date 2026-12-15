import type { PixKeyType } from './br';

export type TxType = 'receita' | 'despesa';

export interface Transaction {
  id: string;
  type: TxType;
  description: string;
  amount: number;
  category: string;
  dueDate: string; // YYYY-MM-DD
  paid: boolean;
  paidDate?: string;
  notificationIds: string[];
  createdAt: string;
  /** Favorecido (despesa) ou pagador (receita) — opcional */
  counterparty?: string;
  /** CPF/CNPJ cifrado (AES-256-GCM) e máscara para exibição */
  documentEnc?: string;
  documentMask?: string;
  /** Chave Pix cifrada (AES-256-GCM), tipo e máscara para exibição */
  pixKeyType?: PixKeyType;
  pixKeyEnc?: string;
  pixKeyMask?: string;
}

/** Dados sensíveis em texto claro — existem só em memória, no formulário. */
export interface SensitiveInput {
  document?: string;
  pixKeyType?: PixKeyType;
  pixKey?: string;
}

export interface Settings {
  notificationsEnabled: boolean;
  daysBefore: number; // lembrete N dias antes do vencimento
  hour: number; // horário do lembrete
  lockEnabled: boolean; // exige PIN ao abrir
  biometricEnabled: boolean; // permite desbloqueio por digital/rosto
}

export const CATEGORIES: Record<TxType, string[]> = {
  receita: ['Salário', 'Vendas', 'Serviços', 'Investimentos', 'Aluguel', 'Outros'],
  despesa: ['Moradia', 'Alimentação', 'Transporte', 'Saúde', 'Educação', 'Lazer', 'Contas', 'Impostos', 'Outros'],
};
