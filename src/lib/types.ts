export type CurrencyCode = 'USD' | 'VES' | 'EUR' | 'USDT';
export const CURRENCIES: CurrencyCode[] = ['USD', 'VES', 'EUR', 'USDT'];

/** Cómo se muestran los montos en la app. La contabilidad interna SIEMPRE es en USD. */
export type DisplayRate = 'USD' | 'BCV' | 'BINANCE';
export type ThemePref = 'light' | 'dark' | 'auto';

export interface Profile {
  id: string;
  name: string;
  color: string;
  emoji?: string;
  relation?: string;
  createdAt: string;
}

export type AccountType = 'bank' | 'wallet' | 'cash' | 'crypto' | 'investment' | 'other';

export interface Account {
  kind: 'account';
  id: string;
  name: string;
  profileId: string;
  type: AccountType;
  currency: CurrencyCode;
  initialBalance: number;
  color: string;
  icon: string;
  provider?: string;
  note?: string;
  archived?: boolean;
  createdAt: string;
}

export type CardType = 'debit' | 'credit' | 'virtual' | 'prepaid';

export interface Card {
  kind: 'card';
  id: string;
  name: string;
  profileId: string;
  issuer: string;
  network: 'Visa' | 'Mastercard' | 'Amex' | 'Otra';
  cardType: CardType;
  currency: CurrencyCode;
  last4: string;
  /** En débito/prepago/virtual es el saldo. En crédito, la deuda (negativo). */
  initialBalance: number;
  creditLimit?: number;
  closingDay?: number;
  dueDay?: number;
  theme: string;
  note?: string;
  archived?: boolean;
  createdAt: string;
}

export type Source = Account | Card;

export type CategoryKind = 'expense' | 'income' | 'fee';

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  kind: CategoryKind;
}

export type TxnType = 'expense' | 'income' | 'transfer' | 'fee';

export interface TxnMovement {
  sourceId: string;
  /** Monto con signo, en la moneda de la fuente. */
  amount: number;
}

export interface Txn {
  id: string;
  type: TxnType;
  date: string;
  title: string;
  categoryId?: string;
  note?: string;
  movements: TxnMovement[];
  linkedTxnId?: string;
  feeRuleId?: string;
  posInvoiceId?: string;
  createdAt: string;
}

export type FeeTrigger = 'recarga' | 'retiro' | 'cambio' | 'venta' | 'transferencia' | 'otro';

export interface FeeRule {
  id: string;
  name: string;
  percent: number;
  fixed: number;
  fixedCurrency: CurrencyCode;
  trigger: FeeTrigger;
  destinationSourceId: string;
  active: boolean;
  note?: string;
  createdAt: string;
}

export interface Budget {
  id: string;
  categoryId: string;
  limitUsd: number;
}

export interface FxState {
  /** Tasa oficial BCV: bolívares por dólar. */
  bcv: { usd: number; eur: number; updatedAt: string; source: 'bcv' | 'respaldo' | 'manual' };
  /** Dólar Binance P2P (USDT/VES): bolívares por USDT. */
  binance: { usd: number; updatedAt: string; source: 'binance' | 'respaldo' | 'manual' };
  /** USD por 1 EUR (se actualiza con BCV o manual). */
  eurUsd: number;
  /** Con qué tasa se valoran los saldos en bolívares dentro del patrimonio. */
  valuation: 'bcv' | 'binance';
  updatedAt: string;
}

export type AiProvider = 'local' | 'gemini' | 'groq' | 'openrouter' | 'ollama';

export interface AiSettings {
  provider: AiProvider;
  model: string;
  apiKey: string;
  ollamaUrl: string;
  contextMode: 'compact' | 'full';
  /** Envía solo agregados (menos tokens) y omite movimientos recientes. */
  savingsMode: boolean;
}

export interface AresSettings {
  enabled: boolean;
  accountId?: string;
  feePercent: number;
  feeAccountId?: string;
  lastImportAt?: string;
}

export interface Settings {
  userName: string;
  baseDisplay: DisplayRate;
  theme: ThemePref;
  ai: AiSettings;
  ares: AresSettings;
  onboarded: boolean;
  createdAt: string;
}

export interface AresClient {
  documento: string;
  nombre: string;
  tipo: string;
}

export interface AresProduct {
  id: string;
  codigo: string;
  nombre: string;
  precioUsd: number;
  stock: number;
  categoria?: string;
}

export interface AresImportLog {
  id: string;
  at: string;
  fileName: string;
  invoices: number;
  skipped: number;
  clients: number;
  products: number;
  totalUsd: number;
  feesUsd: number;
}

export interface AresData {
  clients: AresClient[];
  products: AresProduct[];
  imports: AresImportLog[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  at: string;
  via?: 'local' | 'ia' | 'ia-fallback';
  provider?: string;
  tokensEstimate?: number;
}

export interface AppData {
  version: number;
  profiles: Profile[];
  accounts: Account[];
  cards: Card[];
  categories: Category[];
  txns: Txn[];
  feeRules: FeeRule[];
  budgets: Budget[];
  fx: FxState;
  settings: Settings;
  ares: AresData;
  chat: ChatMessage[];
}

export interface TxnDraft {
  type: TxnType;
  date: string;
  title: string;
  categoryId?: string;
  note?: string;
  movements: TxnMovement[];
  fee?: {
    ruleId?: string;
    label: string;
    amountUsd: number;
    destinationSourceId: string;
  };
  posInvoiceId?: string;
  feeRuleId?: string;
}

export interface FeeRuleInput {
  name: string;
  percent: number;
  fixed: number;
  fixedCurrency: CurrencyCode;
  trigger: FeeTrigger;
  destinationSourceId: string;
  active: boolean;
  note?: string;
}

export interface AccountInput {
  name: string;
  profileId: string;
  type: AccountType;
  currency: CurrencyCode;
  initialBalance: number;
  color: string;
  icon: string;
  provider?: string;
  note?: string;
}

export interface CardInput {
  name: string;
  profileId: string;
  issuer: string;
  network: Card['network'];
  cardType: CardType;
  currency: CurrencyCode;
  last4: string;
  initialBalance: number;
  creditLimit?: number;
  closingDay?: number;
  dueDay?: number;
  theme: string;
  note?: string;
}

export interface ProfileInput {
  name: string;
  color: string;
  emoji?: string;
  relation?: string;
}
