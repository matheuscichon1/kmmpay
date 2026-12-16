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
  /** Parcelas/repetições criadas juntas compartilham o seriesId */
  seriesId?: string;
  seriesIndex?: number; // 1..seriesTotal
  seriesTotal?: number;
  paymentMethod?: PaymentMethod;
  /** Comprovantes: ids de arquivos cifrados no aparelho */
  attachments?: string[];
}

export type PaymentMethod = 'pix' | 'boleto' | 'cartao' | 'dinheiro' | 'transferencia';
export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'pix', label: 'Pix' },
  { value: 'boleto', label: 'Boleto' },
  { value: 'cartao', label: 'Cartão' },
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'transferencia', label: 'Transferência' },
];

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
  meiLimit: number; // limite anual de faturamento do MEI (R$)
}

export interface Category {
  id: string;
  name: string;
  type: TxType;
  /** Arquivada: some do cadastro de lançamentos, mas continua nos relatórios */
  archived?: boolean;
}

export const MAX_CATEGORY_NAME = 40;

/** Categorias iniciais pensadas para MEI (Simples Nacional). O usuário pode editar, criar e arquivar. */
export const DEFAULT_CATEGORIES: Record<TxType, string[]> = {
  receita: ['Venda de mercadorias', 'Prestação de serviços', 'Revenda', 'Comissões', 'Outras receitas'],
  despesa: [
    'DAS-MEI',
    'Fornecedores / mercadorias',
    'Aluguel',
    'Energia, água e internet',
    'Telefone',
    'Transporte e combustível',
    'Marketing e anúncios',
    'Taxas de maquininha e bancárias',
    'Contador',
    'Equipamentos e manutenção',
    'Pró-labore / retirada',
    'Outras despesas',
  ],
};
