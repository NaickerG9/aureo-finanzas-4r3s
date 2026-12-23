import type {
  Account,
  AppData,
  Card,
  Category,
  CurrencyCode,
  FeeRule,
  Profile,
  Txn,
  TxnMovement,
  TxnType,
} from './types';
import { DEFAULT_CATEGORIES, defaultFx, defaultSettings } from './defaults';
import { convertBetween, round2 } from './money';
import { commissionUsd } from './finance';
import { startOfDay } from './finance';
import { addDays } from './utils';

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const P = { luis: 'p-luis', nai: 'p-nai', negocio: 'p-negocio' } as const;

/** Datos de demostración deterministas (relativos a `now`), pensados para Venezuela: USD + Bs + Binance. */
export function buildDemoData(userName: string, now: Date = new Date()): AppData {
  const fx = defaultFx();
  fx.updatedAt = now.toISOString();
  fx.bcv.updatedAt = now.toISOString();
  fx.binance.updatedAt = now.toISOString();
  const rnd = mulberry32(0x4a523353);
  const between = (min: number, max: number) => min + rnd() * (max - min);
  const pick = <T,>(list: T[]): T => list[Math.floor(rnd() * list.length)];
  const chance = (p: number) => rnd() < p;
  const created = now.toISOString();
  const firstName = userName.trim() || 'Luis';

  const profiles: Profile[] = [
    { id: P.luis, name: firstName, color: '#C9963C', emoji: '✦', relation: 'Principal', createdAt: created },
    { id: P.nai, name: 'Nai', color: '#6B5BD2', emoji: '❋', relation: 'Familia', createdAt: created },
    { id: P.negocio, name: 'Negocio 4R3S', color: '#1E9E72', emoji: '◆', relation: 'POS', createdAt: created },
  ];

  const accounts: Account[] = [
    { kind: 'account', id: 'a-binance', name: 'Binance Spot', profileId: P.luis, type: 'crypto', currency: 'USDT', initialBalance: 420, color: '#E0A63A', icon: 'coins', provider: 'Binance', note: 'USDT disponible en Spot', createdAt: created },
    { kind: 'account', id: 'a-banesco', name: 'Banesco', profileId: P.luis, type: 'bank', currency: 'VES', initialBalance: 95000, color: '#0E5AA7', icon: 'landmark', provider: 'Banesco', note: 'Cuenta en bolívares', createdAt: created },
    { kind: 'account', id: 'a-cash', name: 'Efectivo $', profileId: P.luis, type: 'cash', currency: 'USD', initialBalance: 210, color: '#1E9E72', icon: 'banknote', provider: 'Efectivo', createdAt: created },
    { kind: 'account', id: 'a-vnl', name: 'VNL Saldo', profileId: P.luis, type: 'wallet', currency: 'USD', initialBalance: 120, color: '#7C5CFF', icon: 'wallet', provider: 'VNL', createdAt: created },
    { kind: 'account', id: 'a-nai-bancamiga', name: 'Bancamiga', profileId: P.nai, type: 'bank', currency: 'VES', initialBalance: 240000, color: '#D95F45', icon: 'landmark', provider: 'Bancamiga', note: 'Cuenta de Nai', createdAt: created },
    { kind: 'account', id: 'a-nai-zinli', name: 'Zinli', profileId: P.nai, type: 'wallet', currency: 'USD', initialBalance: 45, color: '#18A5C9', icon: 'wallet', provider: 'Zinli', note: 'Billetera de Nai', createdAt: created },
    { kind: 'account', id: 'a-pos-caja', name: 'Caja 4R3S POS', profileId: P.negocio, type: 'cash', currency: 'USD', initialBalance: 150, color: '#1E9E72', icon: 'store', provider: 'Ares Inventory', note: 'Efectivo de la caja del POS', createdAt: created },
    { kind: 'account', id: 'a-pos-pagomovil', name: 'Pago Móvil 4R3S', profileId: P.negocio, type: 'bank', currency: 'VES', initialBalance: 60000, color: '#C9963C', icon: 'smartphone', provider: 'Pago Móvil', note: 'Cobros por Pago Móvil del POS', createdAt: created },
  ];

  const cards: Card[] = [
    { kind: 'card', id: 'c-binance-card', name: 'Binance Card', profileId: P.luis, issuer: 'Binance', network: 'Visa', cardType: 'debit', currency: 'USD', last4: '4821', initialBalance: 180, theme: 'binance', note: 'Tarjeta de débito en USD', createdAt: created },
    { kind: 'card', id: 'c-vnl-card', name: 'VNL Card', profileId: P.luis, issuer: 'VNL', network: 'Mastercard', cardType: 'virtual', currency: 'USD', last4: '7390', initialBalance: 65, theme: 'vnl', note: 'Tarjeta virtual', createdAt: created },
    { kind: 'card', id: 'c-banesco-platinum', name: 'Banesco Platinum', profileId: P.luis, issuer: 'Banesco', network: 'Mastercard', cardType: 'credit', currency: 'USD', last4: '1044', initialBalance: -260, creditLimit: 800, closingDay: 25, dueDay: 5, theme: 'banesco', note: 'Tarjeta de crédito', createdAt: created },
    { kind: 'card', id: 'c-zinli-card', name: 'Zinli Card', profileId: P.nai, issuer: 'Zinli', network: 'Visa', cardType: 'prepaid', currency: 'USD', last4: '2216', initialBalance: 30, theme: 'zinli', note: 'Tarjeta prepago de Nai', createdAt: created },
  ];

  const currencyOf = new Map<string, CurrencyCode>();
  for (const a of accounts) currencyOf.set(a.id, a.currency);
  for (const c of cards) currencyOf.set(c.id, c.currency);

  const toSourceCurrency = (sourceId: string, usdAmount: number): number => {
    const cur = currencyOf.get(sourceId) ?? 'USD';
    return round2(convertBetween(usdAmount, 'USD', cur, fx));
  };

  const txns: Txn[] = [];
  let seq = 0;
  let invoiceNo = 1000 + 126 * 2;

  const at = (day: Date, hour: number, minute: number): Date => {
    const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0);
    if (d.getTime() > now.getTime()) {
      return new Date(now.getTime() - (5 + Math.floor(rnd() * 240)) * 60000);
    }
    return d;
  };

  const push = (
    type: TxnType,
    date: Date,
    title: string,
    movements: TxnMovement[],
    categoryId?: string,
    extra: Partial<Txn> = {},
  ) => {
    seq += 1;
    txns.push({
      id: `demo-${String(seq).padStart(4, '0')}`,
      type,
      date: date.toISOString(),
      title,
      categoryId,
      movements: movements.map((m) => ({ sourceId: m.sourceId, amount: round2(m.amount) })),
      createdAt: date.toISOString(),
      note: extra.note,
      feeRuleId: extra.feeRuleId,
      posInvoiceId: extra.posInvoiceId,
    });
  };

  const feeRules: FeeRule[] = [
    { id: 'r-recarga', name: 'Recarga Binance', percent: 3, fixed: 0, fixedCurrency: 'USD', trigger: 'recarga', destinationSourceId: 'a-binance', active: true, note: 'Recargas de tarjetas y billeteras', createdAt: created },
    { id: 'r-retiro-vnl', name: 'Retiro VNL', percent: 2.5, fixed: 0.5, fixedCurrency: 'USD', trigger: 'retiro', destinationSourceId: 'a-cash', active: true, note: 'Retiro de saldo VNL a efectivo', createdAt: created },
    { id: 'r-cambio', name: 'Cambio de divisas', percent: 2, fixed: 0, fixedCurrency: 'USD', trigger: 'cambio', destinationSourceId: 'a-binance', active: true, note: 'Compra y venta de dólares', createdAt: created },
    { id: 'r-pos', name: 'Venta POS · tarjeta', percent: 5, fixed: 0, fixedCurrency: 'USD', trigger: 'venta', destinationSourceId: 'a-pos-caja', active: true, note: 'Comisión por cobros con tarjeta en el POS', createdAt: created },
  ];

  const charged = (rule: FeeRule, baseUsd: number): TxnMovement[] => {
    const feeUsd = commissionUsd({ fx }, rule, baseUsd);
    return [{ sourceId: rule.destinationSourceId, amount: toSourceCurrency(rule.destinationSourceId, feeUsd) }];
  };

  /* ── Gastos de Luis: fuente según pesos ── */
  type SpendOption = { title: string; cat: string; min: number; max: number };
  const foodOptions: SpendOption[] = [
    { title: 'Almuerzo ejecutivo', cat: 'cat-food', min: 6, max: 11 },
    { title: 'Café y cachitos', cat: 'cat-food', min: 2.5, max: 5.5 },
    { title: 'Mercado semanal', cat: 'cat-food', min: 22, max: 40 },
    { title: 'Rappi · cena', cat: 'cat-food', min: 9, max: 19 },
    { title: 'Supermercado', cat: 'cat-food', min: 14, max: 32 },
    { title: 'Panadería', cat: 'cat-food', min: 1.5, max: 4 },
    { title: 'Almuerzo con Nai', cat: 'cat-food', min: 16, max: 28 },
    { title: 'Comida rápida', cat: 'cat-food', min: 5, max: 9 },
  ];
  const transportOptions: SpendOption[] = [
    { title: 'Gasolina / transporte', cat: 'cat-transport', min: 3, max: 9 },
    { title: 'Taxi · Yummy', cat: 'cat-transport', min: 3, max: 6.5 },
    { title: 'Estacionamiento', cat: 'cat-transport', min: 1, max: 3 },
    { title: 'Peaje + gasolina', cat: 'cat-transport', min: 5, max: 12 },
  ];
  const leisureOptions: SpendOption[] = [
    { title: 'Cine con Nai', cat: 'cat-leisure', min: 9, max: 18 },
    { title: 'Salida a cenar', cat: 'cat-leisure', min: 18, max: 34 },
    { title: 'Steam · videojuego', cat: 'cat-leisure', min: 6, max: 25 },
    { title: 'Concierto / evento', cat: 'cat-leisure', min: 15, max: 40 },
  ];
  const shoppingOptions: SpendOption[] = [
    { title: 'Amazon · pedido', cat: 'cat-shopping', min: 15, max: 55 },
    { title: 'Ropa · Zara', cat: 'cat-shopping', min: 20, max: 60 },
    { title: 'MercadoLibre', cat: 'cat-shopping', min: 8, max: 35 },
    { title: 'Accesorios tech', cat: 'cat-shopping', min: 10, max: 45 },
  ];
  const healthOptions: SpendOption[] = [
    { title: 'Farmacia', cat: 'cat-health', min: 6, max: 22 },
    { title: 'Consulta médica', cat: 'cat-health', min: 20, max: 40 },
  ];
  const homeOptions: SpendOption[] = [
    { title: 'Ferretería / hogar', cat: 'cat-home', min: 8, max: 28 },
    { title: 'Limpieza y súper', cat: 'cat-home', min: 10, max: 26 },
    { title: 'Recarga de gas', cat: 'cat-home', min: 5, max: 12 },
  ];

  const luisSource = (): string => {
    const r = rnd();
    if (r < 0.42) return 'c-binance-card';
    if (r < 0.65) return 'a-banesco';
    if (r < 0.79) return 'a-cash';
    if (r < 0.87) return 'c-vnl-card';
    return 'c-banesco-platinum';
  };

  const spend = (day: Date, hour: number, minute: number, opt: SpendOption, sourceId?: string) => {
    const source = sourceId ?? luisSource();
    const usdAmount = round2(between(opt.min, opt.max));
    push('expense', at(day, hour, minute), opt.title, [{ sourceId: source, amount: -toSourceCurrency(source, usdAmount) }], opt.cat);
  };

  const posClients = ['Cliente ocasional', 'María G.', 'Carlos R.', 'José C.', 'Andrea P.', 'Cliente ocasional', 'Daniela M.', 'Luis H.'];

  for (let offset = 125; offset >= 0; offset -= 1) {
    const day = startOfDay(addDays(now, -offset));
    const dom = day.getDate();
    const dow = day.getDay();
    const weekend = dow === 0 || dow === 6;

    /* ── Ingresos y flujos fijos ── */
    if (dom === 1 || dom === 15) {
      push('income', at(day, 9, 5), dom === 15 ? 'Salario · 2da quincena' : 'Salario · 1ra quincena', [{ sourceId: 'a-binance', amount: 290 }], 'cat-salary');
    }
    if (dom === 8) {
      push('income', at(day, 11, 30), 'Remesa · familiar', [{ sourceId: 'a-binance', amount: 60 + pick([0, 20, 40]) }], 'cat-remittances');
    }
    if (dom === 2) {
      const amount = pick([100, 120]);
      push('transfer', at(day, 9, 40), 'Apoyo mensual a Nai', [
        { sourceId: 'a-binance', amount: -amount },
        { sourceId: 'a-nai-zinli', amount },
      ]);
    }
    if (dom === 3) {
      const usd = pick([170, 200]);
      push('transfer', at(day, 10, 5), 'Venta USDT → Banesco', [
        { sourceId: 'a-binance', amount: -usd },
        { sourceId: 'a-banesco', amount: toSourceCurrency('a-banesco', usd) },
      ]);
    }
    if (dom === 5) {
      push('expense', at(day, 10, 15), pick(['Servicios · Internet + luz', 'Servicios · Fibra óptica y electricidad']), [
        { sourceId: 'a-banesco', amount: -toSourceCurrency('a-banesco', between(38, 52)) },
      ], 'cat-services');
    }
    if (dom === 12) {
      push('expense', at(day, 20, 0), 'Suscripción · Streaming', [{ sourceId: 'c-binance-card', amount: -9.99 }], 'cat-leisure');
    }
    if (dom === 14) {
      push('transfer', at(day, 10, 10), 'Recarga VNL', [{ sourceId: 'a-binance', amount: -60 }, { sourceId: 'c-vnl-card', amount: 60 }]);
    }
    if (dom === 16) {
      push('transfer', at(day, 10, 0), 'Nai · Ahorro a Bancamiga', [
        { sourceId: 'a-nai-zinli', amount: -25 },
        { sourceId: 'a-nai-bancamiga', amount: toSourceCurrency('a-nai-bancamiga', 25) },
      ]);
    }
    if (dom === 17) {
      const usd = pick([140, 160]);
      push('transfer', at(day, 10, 20), 'Venta USDT → Banesco', [
        { sourceId: 'a-binance', amount: -usd },
        { sourceId: 'a-banesco', amount: toSourceCurrency('a-banesco', usd) },
      ]);
    }
    if (dom === 20) {
      push('transfer', at(day, 12, 20), 'Retiro en efectivo', [{ sourceId: 'a-binance', amount: -40 }, { sourceId: 'a-cash', amount: 40 }]);
    }
    if (dom === 22) {
      const pay = pick([55, 65, 75]);
      push('transfer', at(day, 9, 10), 'Pago tarjeta Banesco Platinum', [
        { sourceId: 'a-banesco', amount: -toSourceCurrency('a-banesco', pay) },
        { sourceId: 'c-banesco-platinum', amount: pay },
      ]);
    }
    if (dom === 6 || dom === 21) {
      push('transfer', at(day, 11, 0), 'Recarga Binance Card', [{ sourceId: 'a-binance', amount: -150 }, { sourceId: 'c-binance-card', amount: 150 }]);
    }
    if (dow === 1) {
      const amount = pick([60, 70, 80]);
      push('transfer', at(day, 18, 30), 'Retiro semanal del negocio', [
        { sourceId: 'a-pos-caja', amount: -amount },
        { sourceId: 'a-binance', amount: amount },
      ]);
    }

    /* ── Gastos cotidianos de Luis ── */
    if (chance(weekend ? 0.8 : 0.58)) {
      spend(day, Math.floor(between(8, 13)), Math.floor(between(0, 59)), pick(foodOptions));
    }
    if (weekend && chance(0.42)) {
      spend(day, Math.floor(between(15, 21)), Math.floor(between(0, 59)), pick(foodOptions));
    }
    if (!weekend && chance(0.52)) {
      spend(day, Math.floor(between(7, 19)), Math.floor(between(0, 59)), pick(transportOptions));
    }
    if (chance(weekend ? 0.36 : 0.1)) {
      const opt = pick(leisureOptions);
      const useCredit = chance(0.3) ? 'c-banesco-platinum' : 'c-binance-card';
      spend(day, Math.floor(between(17, 22)), Math.floor(between(0, 59)), opt, useCredit);
    }
    if (chance(weekend ? 0.16 : 0.05)) {
      const useCredit = chance(0.35) ? 'c-banesco-platinum' : undefined;
      spend(day, Math.floor(between(12, 21)), Math.floor(between(0, 59)), pick(shoppingOptions), useCredit);
    }
    if (chance(0.045)) {
      spend(day, Math.floor(between(9, 18)), Math.floor(between(0, 59)), pick(healthOptions));
    }
    if (chance(0.07)) {
      spend(day, Math.floor(between(9, 19)), Math.floor(between(0, 59)), pick(homeOptions));
    }
    if (chance(0.02)) {
      spend(day, Math.floor(between(10, 18)), Math.floor(between(0, 59)), { title: 'Juguetes y arena · mascota', cat: 'cat-pets', min: 7, max: 18 }, 'a-cash');
    }

    /* ── Gastos propios de Nai ── */
    if (chance(0.3)) {
      const fromZinli = chance(0.45);
      const usd = round2(between(4, 16));
      const src = fromZinli ? 'a-nai-zinli' : 'a-nai-bancamiga';
      push('expense', at(day, Math.floor(between(9, 19)), Math.floor(between(0, 59))), pick(['Nai · Mercado', 'Nai · Almuerzo', 'Nai · Transporte', 'Nai · Farmacia', 'Nai · Café']), [
        { sourceId: src, amount: -toSourceCurrency(src, usd) },
      ], pick(['cat-food', 'cat-food', 'cat-transport', 'cat-health']));
    }

    /* ── Ventas del POS (4R3S Inventory) ── */
    const salesCount = weekend ? 2 + Math.floor(rnd() * 3) : 1 + Math.floor(rnd() * 3);
    for (let s = 0; s < salesCount; s += 1) {
      const usd = round2(between(3, weekend ? 32 : 22));
      const byPagoMovil = chance(0.36);
      const src = byPagoMovil ? 'a-pos-pagomovil' : 'a-pos-caja';
      invoiceNo += 1;
      push(
        'income',
        at(day, Math.floor(between(8, 20)), Math.floor(between(0, 59))),
        `Venta POS #${invoiceNo} · ${pick(posClients)}`,
        [{ sourceId: src, amount: toSourceCurrency(src, usd) }],
        'cat-sales',
        { posInvoiceId: `demo-pos-${invoiceNo}` },
      );
    }

    /* ── Comisiones cobradas ── */
    if (chance(0.3)) {
      const rule = feeRules[0];
      const base = round2(between(40, 160));
      push('fee', at(day, Math.floor(between(10, 19)), Math.floor(between(0, 59))), `Comisión · ${rule.name}`, charged(rule, base), 'cat-fee', { feeRuleId: rule.id, note: `Base: $${base.toFixed(2)}` });
    }
    if (chance(0.22)) {
      const rule = feeRules[1];
      const base = round2(between(30, 85));
      push('fee', at(day, Math.floor(between(10, 19)), Math.floor(between(0, 59))), `Comisión · ${rule.name}`, charged(rule, base), 'cat-fee', { feeRuleId: rule.id, note: `Base: $${base.toFixed(2)}` });
    }
    if (dow === 4 && chance(0.75)) {
      const rule = feeRules[2];
      const base = round2(between(100, 380));
      push('fee', at(day, Math.floor(between(11, 18)), Math.floor(between(0, 59))), `Comisión · ${rule.name}`, charged(rule, base), 'cat-fee', { feeRuleId: rule.id, note: `Base: $${base.toFixed(2)}` });
    }
    if (dow === 6 && chance(0.8)) {
      const rule = feeRules[3];
      const base = round2(between(45, 170));
      push('fee', at(day, Math.floor(between(13, 20)), Math.floor(between(0, 59))), `Comisión · ${rule.name}`, charged(rule, base), 'cat-fee', { feeRuleId: rule.id, note: `Base: $${base.toFixed(2)}` });
    }
  }

  txns.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const budgets = [
    { id: 'b-food', categoryId: 'cat-food', limitUsd: 320 },
    { id: 'b-transport', categoryId: 'cat-transport', limitUsd: 95 },
    { id: 'b-leisure', categoryId: 'cat-leisure', limitUsd: 100 },
    { id: 'b-services', categoryId: 'cat-services', limitUsd: 85 },
    { id: 'b-home', categoryId: 'cat-home', limitUsd: 70 },
    { id: 'b-shopping', categoryId: 'cat-shopping', limitUsd: 120 },
    { id: 'b-health', categoryId: 'cat-health', limitUsd: 45 },
  ];

  const categories: Category[] = DEFAULT_CATEGORIES.map((c) => ({ ...c }));

  return {
    version: 1,
    profiles,
    accounts,
    cards,
    categories,
    txns,
    feeRules,
    budgets,
    fx,
    settings: {
      ...defaultSettings(),
      userName: firstName,
      onboarded: true,
      createdAt: created,
    },
    ares: { clients: [], products: [], imports: [] },
    chat: [],
  };
}

/** Base limpia para empezar de cero (sin datos de ejemplo). */
export function buildBlankData(userName: string, now: Date = new Date()): AppData {
  const created = now.toISOString();
  const fx = defaultFx();
  fx.updatedAt = created;
  return {
    version: 1,
    profiles: [
      { id: 'p-me', name: userName.trim() || 'Mi cuenta', color: '#C9963C', emoji: '✦', relation: 'Principal', createdAt: created },
    ],
    accounts: [],
    cards: [],
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    txns: [],
    feeRules: [],
    budgets: [],
    fx,
    settings: { ...defaultSettings(), userName: userName.trim() || 'Mi cuenta', onboarded: true, createdAt: created },
    ares: { clients: [], products: [], imports: [] },
    chat: [],
  };
}
