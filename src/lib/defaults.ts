import type {
  AccountType,
  AiProvider,
  AppData,
  Category,
  CurrencyCode,
  FeeTrigger,
  FxState,
  Settings,
} from './types';

export type IconKey =
  | 'landmark'
  | 'wallet'
  | 'banknote'
  | 'coins'
  | 'trending-up'
  | 'circle-dollar'
  | 'smartphone'
  | 'credit-card'
  | 'piggy-bank'
  | 'briefcase'
  | 'shield'
  | 'zap'
  | 'utensils'
  | 'car'
  | 'home'
  | 'popcorn'
  | 'heart'
  | 'graduation'
  | 'shopping-bag'
  | 'paw'
  | 'gift'
  | 'receipt'
  | 'shapes'
  | 'store'
  | 'laptop'
  | 'send'
  | 'hand-coins';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-food', name: 'Comida', icon: 'utensils', color: '#E2684A', kind: 'expense' },
  { id: 'cat-transport', name: 'Transporte', icon: 'car', color: '#3B82C4', kind: 'expense' },
  { id: 'cat-services', name: 'Servicios', icon: 'zap', color: '#D99A2B', kind: 'expense' },
  { id: 'cat-home', name: 'Hogar', icon: 'home', color: '#5E8C6A', kind: 'expense' },
  { id: 'cat-leisure', name: 'Ocio', icon: 'popcorn', color: '#7C5CD6', kind: 'expense' },
  { id: 'cat-health', name: 'Salud', icon: 'heart', color: '#D6577E', kind: 'expense' },
  { id: 'cat-education', name: 'Educación', icon: 'graduation', color: '#4F6BD8', kind: 'expense' },
  { id: 'cat-shopping', name: 'Compras', icon: 'shopping-bag', color: '#C4589B', kind: 'expense' },
  { id: 'cat-pets', name: 'Mascotas', icon: 'paw', color: '#2F9E9E', kind: 'expense' },
  { id: 'cat-gifts', name: 'Regalos', icon: 'gift', color: '#C9963C', kind: 'expense' },
  { id: 'cat-fees-paid', name: 'Comisiones y cargos', icon: 'receipt', color: '#8A8578', kind: 'expense' },
  { id: 'cat-other', name: 'Otros', icon: 'shapes', color: '#7A8791', kind: 'expense' },
  { id: 'cat-sales', name: 'Ventas POS', icon: 'store', color: '#1E9E72', kind: 'income' },
  { id: 'cat-salary', name: 'Salario', icon: 'briefcase', color: '#2E9E5B', kind: 'income' },
  { id: 'cat-freelance', name: 'Freelance', icon: 'laptop', color: '#2F9E9E', kind: 'income' },
  { id: 'cat-remittances', name: 'Remesas', icon: 'send', color: '#3E8FB0', kind: 'income' },
  { id: 'cat-other-income', name: 'Otros ingresos', icon: 'piggy-bank', color: '#7BA33A', kind: 'income' },
  { id: 'cat-fee', name: 'Comisiones cobradas', icon: 'hand-coins', color: '#C9963C', kind: 'fee' },
];

export const PROFILE_COLORS = [
  '#C9963C',
  '#6B5BD2',
  '#1E9E72',
  '#D95F45',
  '#3B82C4',
  '#C4589B',
  '#2F9E9E',
  '#8A6A3B',
];

export const ACCOUNT_COLORS = [
  '#C9963C',
  '#1E9E72',
  '#3B82C4',
  '#6B5BD2',
  '#D95F45',
  '#2F9E9E',
  '#C4589B',
  '#5E6B63',
  '#E0A63A',
  '#0E5AA7',
];

export const ACCOUNT_ICON_OPTIONS: IconKey[] = [
  'landmark',
  'wallet',
  'banknote',
  'coins',
  'smartphone',
  'trending-up',
  'piggy-bank',
  'circle-dollar',
  'shield',
  'briefcase',
];

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  bank: 'Cuenta bancaria',
  wallet: 'Billetera digital',
  cash: 'Efectivo',
  crypto: 'Cripto / Exchange',
  investment: 'Inversión',
  other: 'Otra',
};

export interface AccountPreset {
  name: string;
  provider: string;
  type: AccountType;
  currency: CurrencyCode;
  color: string;
  icon: IconKey;
}

export const ACCOUNT_PRESETS: AccountPreset[] = [
  { name: 'Binance Spot', provider: 'Binance', type: 'crypto', currency: 'USDT', color: '#E0A63A', icon: 'coins' },
  { name: 'Banesco', provider: 'Banesco', type: 'bank', currency: 'VES', color: '#0E5AA7', icon: 'landmark' },
  { name: 'Bancamiga', provider: 'Bancamiga', type: 'bank', currency: 'VES', color: '#D95F45', icon: 'landmark' },
  { name: 'Mercantil', provider: 'Mercantil', type: 'bank', currency: 'VES', color: '#2F3E5C', icon: 'landmark' },
  { name: 'Pago Móvil', provider: 'Pago Móvil', type: 'bank', currency: 'VES', color: '#1E9E72', icon: 'smartphone' },
  { name: 'Zinli', provider: 'Zinli', type: 'wallet', currency: 'USD', color: '#18A5C9', icon: 'wallet' },
  { name: 'Zelle', provider: 'Zelle', type: 'wallet', currency: 'USD', color: '#6B5BD2', icon: 'send' },
  { name: 'PayPal', provider: 'PayPal', type: 'wallet', currency: 'USD', color: '#0E5AA7', icon: 'wallet' },
  { name: 'Efectivo $', provider: 'Efectivo', type: 'cash', currency: 'USD', color: '#1E9E72', icon: 'banknote' },
  { name: 'Efectivo Bs', provider: 'Efectivo', type: 'cash', currency: 'VES', color: '#C9963C', icon: 'banknote' },
  { name: 'Apartado USD', provider: 'Ahorro', type: 'investment', currency: 'USD', color: '#8A6A3B', icon: 'piggy-bank' },
];

export interface CardPreset {
  issuer: string;
  name: string;
  network: 'Visa' | 'Mastercard' | 'Amex' | 'Otra';
  cardType: 'debit' | 'credit' | 'virtual' | 'prepaid';
  theme: string;
  currency: CurrencyCode;
  color: string;
}

export const CARD_PRESETS: CardPreset[] = [
  { issuer: 'Binance', name: 'Binance Card', network: 'Visa', cardType: 'debit', theme: 'binance', currency: 'USD', color: '#E0A63A' },
  { issuer: 'VNL', name: 'VNL Card', network: 'Mastercard', cardType: 'virtual', theme: 'vnl', currency: 'USD', color: '#7C5CFF' },
  { issuer: 'Zinli', name: 'Zinli Card', network: 'Visa', cardType: 'prepaid', theme: 'zinli', currency: 'USD', color: '#18A5C9' },
  { issuer: 'Wally', name: 'Wally Card', network: 'Visa', cardType: 'prepaid', theme: 'wally', currency: 'USD', color: '#0FA37F' },
  { issuer: 'Banesco', name: 'Banesco', network: 'Mastercard', cardType: 'credit', theme: 'banesco', currency: 'USD', color: '#0E5AA7' },
  { issuer: 'Bancamiga', name: 'Bancamiga', network: 'Mastercard', cardType: 'debit', theme: 'bancamiga', currency: 'VES', color: '#E36A1E' },
  { issuer: 'PayPal', name: 'PayPal Card', network: 'Mastercard', cardType: 'virtual', theme: 'obsidian', currency: 'USD', color: '#1E6FD9' },
  { issuer: 'Otra', name: 'Tarjeta personalizada', network: 'Visa', cardType: 'debit', theme: 'gold', currency: 'USD', color: '#C9963C' },
];

export const CARD_THEMES: { id: string; label: string }[] = [
  { id: 'binance', label: 'Binance' },
  { id: 'vnl', label: 'VNL' },
  { id: 'zinli', label: 'Zinli' },
  { id: 'wally', label: 'Wally' },
  { id: 'banesco', label: 'Banesco' },
  { id: 'bancamiga', label: 'Bancamiga' },
  { id: 'obsidian', label: 'Obsidiana' },
  { id: 'gold', label: 'Oro' },
  { id: 'emerald', label: 'Esmeralda' },
  { id: 'violet', label: 'Violeta' },
  { id: 'rose', label: 'Rosa' },
  { id: 'silver', label: 'Plata' },
];

export const CARD_TYPE_LABEL: Record<CardPreset['cardType'], string> = {
  debit: 'Débito',
  credit: 'Crédito',
  virtual: 'Virtual',
  prepaid: 'Prepago',
};

export const FEE_TRIGGERS: { id: FeeTrigger; label: string; hint: string }[] = [
  { id: 'recarga', label: 'Recarga', hint: 'Recargar tarjetas o billeteras' },
  { id: 'retiro', label: 'Retiro', hint: 'Retiros de efectivo' },
  { id: 'cambio', label: 'Cambio de divisas', hint: 'Compra / venta de dólares' },
  { id: 'venta', label: 'Venta POS', hint: 'Cobros con punto de venta' },
  { id: 'transferencia', label: 'Transferencia', hint: 'Transferencias recibidas' },
  { id: 'otro', label: 'Otro', hint: 'Servicio personalizado' },
];

export const AI_PROVIDERS: Record<
  AiProvider,
  {
    label: string;
    tagline: string;
    needsKey: boolean;
    defaultModel: string;
    models: string[];
    keyUrl?: string;
    badge: string;
  }
> = {
  local: {
    label: 'Asistente local',
    tagline: 'Respuestas instantáneas con tus datos. No gasta tokens ni internet.',
    needsKey: false,
    defaultModel: 'aureo-local',
    models: [],
    badge: '0 tokens',
  },
  gemini: {
    label: 'Google Gemini',
    tagline: 'Capa gratuita de Google AI Studio. Modelos Flash/Lite: rápidos y económicos.',
    needsKey: true,
    defaultModel: 'gemini-2.5-flash-lite',
    models: ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash'],
    keyUrl: 'https://aistudio.google.com/apikey',
    badge: 'Capa gratis',
  },
  groq: {
    label: 'Groq',
    tagline: 'Inferencia ultrarrápida con capa gratuita. Ideal para chats cortos.',
    needsKey: true,
    defaultModel: 'openai/gpt-oss-20b',
    models: ['openai/gpt-oss-20b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    keyUrl: 'https://console.groq.com/keys',
    badge: 'Capa gratis',
  },
  openrouter: {
    label: 'OpenRouter',
    tagline: 'Modelos gratuitos (:free). Los IDs cambian; puedes escribir el que quieras.',
    needsKey: true,
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
    models: ['meta-llama/llama-3.3-70b-instruct:free', 'google/gemma-3-27b-it:free'],
    keyUrl: 'https://openrouter.ai/keys',
    badge: 'Modelos :free',
  },
  ollama: {
    label: 'Ollama (local)',
    tagline: 'Tu propia PC o servidor. Costo $0, privacidad total.',
    needsKey: false,
    defaultModel: 'llama3.2:3b',
    models: ['llama3.2:3b', 'qwen2.5:3b', 'llama3.2:1b'],
    keyUrl: 'https://ollama.com',
    badge: 'Local · $0',
  },
};

export const VALUATION_LABEL = {
  bcv: 'BCV (oficial)',
  binance: 'Binance P2P',
} as const;

const nowIso = () => new Date().toISOString();

export function defaultFx(): FxState {
  return {
    bcv: { usd: 948.4638, eur: 1015.2072, updatedAt: nowIso(), source: 'respaldo' },
    binance: { usd: 1090.5, updatedAt: nowIso(), source: 'respaldo' },
    eurUsd: 1015.2072 / 948.4638,
    valuation: 'bcv',
    updatedAt: nowIso(),
  };
}

export function defaultSettings(): Settings {
  return {
    userName: '',
    baseDisplay: 'USD',
    theme: 'light',
    ai: {
      provider: 'openrouter',
      model: AI_PROVIDERS.openrouter.defaultModel,
      apiKey: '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',
      ollamaUrl: 'http://localhost:11434',
      contextMode: 'compact',
      savingsMode: true,
    },
    ares: {
      enabled: false,
      feePercent: 0,
    },
    onboarded: false,
    createdAt: nowIso(),
  };
}

export function emptyData(): AppData {
  return {
    version: 1,
    profiles: [],
    accounts: [],
    cards: [],
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    txns: [],
    feeRules: [],
    budgets: [],
    fx: defaultFx(),
    settings: defaultSettings(),
    ares: { clients: [], products: [], imports: [] },
    chat: [],
  };
}

export const STORAGE_KEY = 'aureo-db-v1';
