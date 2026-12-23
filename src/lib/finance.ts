import type {
  Account,
  AppData,
  Budget,
  Card,
  Category,
  FeeRule,
  Source,
  Txn,
  TxnType,
} from './types';
import {
  convertBetween,
  fmtUsd,
  num,
  round2,
  toUsd,
  usdPerUnit,
} from './money';
import { addDays, capitalize, normalizeText } from './utils';

/* ───────────────────────────── Fechas ───────────────────────────── */

export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0);
}

export function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
}

export function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

export function startOfWeek(date: Date): Date {
  const d = startOfDay(date);
  const offset = (d.getDay() + 6) % 7; // lunes = 0
  d.setDate(d.getDate() - offset);
  return d;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  );
}

export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function monthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/** 'YYYY-MM-DD' en hora local, para <input type="date">. */
export function toDateInput(date: Date): string {
  return dayKey(date);
}

/**
 * Convierte el valor de un <input type="date"> en ISO.
 * Si la fecha es hoy usa la hora actual; si es otro día, mediodía local.
 */
export function isoFromDateInput(value: string, keepIso?: string): string {
  const now = new Date();
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return now.toISOString();
  if (isSameDay(parsed, now)) return now.toISOString();
  if (keepIso) {
    const prev = new Date(keepIso);
    if (!Number.isNaN(prev.getTime()) && isSameDay(prev, parsed)) return prev.toISOString();
  }
  parsed.setHours(12, 0, 0, 0);
  return parsed.toISOString();
}

const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

export function shortMonth(date: Date): string {
  return SHORT_MONTHS[date.getMonth()] ?? '';
}

export function formatDayMonth(date: Date): string {
  return `${date.getDate()} ${shortMonth(date)}`;
}

export function formatFullDate(date: Date): string {
  const wd = new Intl.DateTimeFormat('es-VE', { weekday: 'long' }).format(date);
  const m = new Intl.DateTimeFormat('es-VE', { month: 'long' }).format(date);
  return `${capitalize(wd)}, ${date.getDate()} de ${m}`;
}

export function formatTime(date: Date): string {
  return new Intl.DateTimeFormat('es-VE', { hour: '2-digit', minute: '2-digit', hour12: true }).format(date);
}

export function dayLabel(date: Date, now = new Date()): string {
  if (isSameDay(date, now)) return 'Hoy';
  if (isSameDay(date, addDays(now, -1))) return 'Ayer';
  return capitalize(
    new Intl.DateTimeFormat('es-VE', { weekday: 'short', day: 'numeric', month: 'short' }).format(date),
  );
}

export function relativeTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const diff = Math.max(0, now.getTime() - d.getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `el ${formatDayMonth(d)}`;
}

/* ───────────────────────────── Fuentes ───────────────────────────── */

export function isAccount(source: Source): source is Account {
  return source.kind === 'account';
}

export function sourceMap(db: Pick<AppData, 'accounts' | 'cards'>): Map<string, Source> {
  const map = new Map<string, Source>();
  for (const a of db.accounts) map.set(a.id, a);
  for (const c of db.cards) map.set(c.id, c);
  return map;
}

export function sourceById(db: Pick<AppData, 'accounts' | 'cards'>, id: string | undefined): Source | undefined {
  if (!id) return undefined;
  return db.accounts.find((a) => a.id === id) ?? db.cards.find((c) => c.id === id);
}

/** Cuentas y tarjetas activas (no archivadas). */
export function activeSources(db: Pick<AppData, 'accounts' | 'cards'>): Source[] {
  const accounts = db.accounts.filter((a) => !a.archived);
  const cards = db.cards.filter((c) => !c.archived);
  return [...accounts, ...cards];
}

export function sourceKindLabel(source: Source): string {
  if (isAccount(source)) {
    switch (source.type) {
      case 'bank':
        return 'Cuenta bancaria';
      case 'wallet':
        return 'Billetera digital';
      case 'cash':
        return 'Efectivo';
      case 'crypto':
        return 'Cripto';
      case 'investment':
        return 'Inversión';
      default:
        return 'Cuenta';
    }
  }
  switch (source.cardType) {
    case 'credit':
      return 'Tarjeta de crédito';
    case 'debit':
      return 'Tarjeta de débito';
    case 'virtual':
      return 'Tarjeta virtual';
    default:
      return 'Tarjeta prepago';
  }
}

const CARD_THEME_COLOR: Record<string, string> = {
  binance: '#E0A63A',
  vnl: '#7C5CFF',
  zinli: '#18A5C9',
  wally: '#0FA37F',
  banesco: '#0E5AA7',
  bancamiga: '#E36A1E',
  obsidian: '#3B4252',
  gold: '#C9963C',
  emerald: '#1E9E72',
  violet: '#6B5BD2',
  rose: '#D6577E',
  silver: '#8A94A6',
};

/** Color representativo de una cuenta o tarjeta. */
export function sourceColor(source: Source): string {
  return isAccount(source) ? source.color : (CARD_THEME_COLOR[source.theme] ?? '#C9963C');
}

/** Saldo actual en la moneda de la fuente: saldo inicial + movimientos. */
export function sourceBalance(source: Source, txns: Txn[]): number {
  let balance = source.initialBalance;
  for (const t of txns) {
    for (const m of t.movements) {
      if (m.sourceId === source.id) balance += m.amount;
    }
  }
  return round2(balance);
}

export function sourceBalanceUsd(
  db: Pick<AppData, 'accounts' | 'cards' | 'txns' | 'fx'>,
  source: Source,
): number {
  return sourceBalance(source, db.txns) * usdPerUnit(source.currency, db.fx);
}

/** Patrimonio total en USD de todas las fuentes activas (crédito incluido como deuda). */
export function totalUsd(db: Pick<AppData, 'accounts' | 'cards' | 'txns' | 'fx'>): number {
  let total = 0;
  for (const s of activeSources(db)) total += sourceBalance(s, db.txns) * usdPerUnit(s.currency, db.fx);
  return round2(total);
}

/** Deuda total de tarjetas de crédito en USD (positivo). */
export function creditDebtUsd(db: Pick<AppData, 'cards' | 'txns' | 'fx'>): number {
  let debt = 0;
  for (const c of db.cards) {
    if (c.archived || c.cardType !== 'credit') continue;
    const balance = sourceBalance(c, db.txns);
    if (balance < 0) debt += -balance * usdPerUnit(c.currency, db.fx);
  }
  return round2(debt);
}

/**
 * Saldo consolidado de una persona/negocio (perfil).
 * Nota: las transferencias internas entre perfiles NO se eliminan; cada perfil
 * muestra el saldo real de sus propias cuentas.
 */
export function profileTotalUsd(
  db: Pick<AppData, 'accounts' | 'cards' | 'txns' | 'fx'>,
  profileId: string,
): number {
  let total = 0;
  for (const s of activeSources(db)) {
    if (s.profileId !== profileId) continue;
    total += sourceBalance(s, db.txns) * usdPerUnit(s.currency, db.fx);
  }
  return round2(total);
}

export interface ProfileSummary {
  profileId: string;
  totalUsd: number;
  accountsCount: number;
  cardsCount: number;
}

export function profileSummaries(
  db: Pick<AppData, 'accounts' | 'cards' | 'txns' | 'fx' | 'profiles'>,
): ProfileSummary[] {
  return db.profiles.map((p) => {
    const sources = activeSources(db).filter((s) => s.profileId === p.id);
    return {
      profileId: p.id,
      totalUsd: profileTotalUsd(db, p.id),
      accountsCount: sources.filter(isAccount).length,
      cardsCount: sources.filter((s) => !isAccount(s)).length,
    };
  });
}

/* ───────────────────────────── Transacciones ───────────────────────────── */

/** Valor absoluto en USD de una transacción (gastos, ingresos, comisiones y volumen de transferencias). */
export function txnUsd(db: Pick<AppData, 'accounts' | 'cards' | 'fx'>, txn: Txn): number {
  const map = sourceMap(db);
  let total = 0;
  for (const m of txn.movements) {
    const currency = map.get(m.sourceId)?.currency ?? 'USD';
    if (txn.type === 'expense' || txn.type === 'transfer') {
      if (m.amount < 0) total += toUsd(-m.amount, currency, db.fx);
    } else if (m.amount > 0) {
      total += toUsd(m.amount, currency, db.fx);
    }
  }
  return round2(total);
}

/** Efecto neto en el patrimonio (en USD). Las transferencias internas no alteran el total. */
export function txnSignedUsd(db: Pick<AppData, 'accounts' | 'cards' | 'fx'>, txn: Txn): number {
  const value = txnUsd(db, txn);
  if (txn.type === 'income' || txn.type === 'fee') return value;
  if (txn.type === 'expense') return -value;
  return 0;
}

export interface TxnRef {
  source: Source;
  amount: number;
}

/** Movimientos de una transacción con su fuente resuelta. */
export function txnMovements(db: Pick<AppData, 'accounts' | 'cards'>, txn: Txn): TxnRef[] {
  const map = sourceMap(db);
  return txn.movements
    .map((m) => {
      const source = map.get(m.sourceId);
      return source ? { source, amount: m.amount } : null;
    })
    .filter((x): x is TxnRef => x !== null);
}

export function primarySource(db: Pick<AppData, 'accounts' | 'cards'>, txn: Txn): Source | undefined {
  const map = sourceMap(db);
  const preferred =
    txn.type === 'income' || txn.type === 'fee'
      ? txn.movements.find((m) => m.amount > 0)
      : txn.movements.find((m) => m.amount < 0) ?? txn.movements[0];
  return preferred ? map.get(preferred.sourceId) : undefined;
}

/* ───────────────────────────── Resúmenes ───────────────────────────── */

export interface CategorySlice {
  categoryId: string;
  usd: number;
  count: number;
  pct: number;
}

export interface Summary {
  incomeUsd: number;
  expenseUsd: number;
  feesUsd: number;
  incomeCount: number;
  expenseCount: number;
  feeCount: number;
  byCategory: CategorySlice[];
}

export function summarize(
  db: Pick<AppData, 'accounts' | 'cards' | 'fx' | 'txns'>,
  from: Date,
  to: Date,
): Summary {
  let incomeUsd = 0;
  let expenseUsd = 0;
  let feesUsd = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  let feeCount = 0;
  const cats = new Map<string, { usd: number; count: number }>();

  for (const txn of db.txns) {
    const d = new Date(txn.date);
    if (d < from || d > to) continue;
    if (txn.type === 'transfer') continue;
    const value = txnUsd(db, txn);
    if (txn.type === 'expense') {
      expenseUsd += value;
      expenseCount += 1;
      const key = txn.categoryId || 'cat-other';
      const prev = cats.get(key) ?? { usd: 0, count: 0 };
      cats.set(key, { usd: prev.usd + value, count: prev.count + 1 });
    } else if (txn.type === 'income') {
      incomeUsd += value;
      incomeCount += 1;
    } else if (txn.type === 'fee') {
      feesUsd += value;
      feeCount += 1;
    }
  }

  expenseUsd = round2(expenseUsd);
  const byCategory: CategorySlice[] = [...cats.entries()]
    .map(([categoryId, v]) => ({
      categoryId,
      usd: round2(v.usd),
      count: v.count,
      pct: expenseUsd > 0 ? (v.usd / expenseUsd) * 100 : 0,
    }))
    .sort((a, b) => b.usd - a.usd);

  return {
    incomeUsd: round2(incomeUsd),
    expenseUsd,
    feesUsd: round2(feesUsd),
    incomeCount,
    expenseCount,
    feeCount,
    byCategory,
  };
}

export function categoryById(db: Pick<AppData, 'categories'>, id: string | undefined): Category | undefined {
  return db.categories.find((c) => c.id === id);
}

export function categoryName(db: Pick<AppData, 'categories'>, id: string | undefined): string {
  return categoryById(db, id)?.name ?? (id === 'cat-fee' ? 'Comisiones cobradas' : 'Sin categoría');
}

export function categoriesFor(db: Pick<AppData, 'categories'>, kind: 'expense' | 'income'): Category[] {
  return db.categories.filter((c) => c.kind === kind);
}

/* ───────────────────────────── Presupuestos ───────────────────────────── */

export interface BudgetStatus {
  budget: Budget;
  category: Category;
  spentUsd: number;
  limitUsd: number;
  remainingUsd: number;
  progress: number;
}

export function budgetStatuses(
  db: Pick<AppData, 'accounts' | 'cards' | 'fx' | 'txns' | 'budgets' | 'categories'>,
  now = new Date(),
): BudgetStatus[] {
  const from = startOfMonth(now);
  const to = endOfMonth(now);
  const summary = summarize(db, from, to);
  return db.budgets
    .map((budget) => {
      const category = db.categories.find((c) => c.id === budget.categoryId);
      if (!category) return null;
      const spentUsd = summary.byCategory.find((c) => c.categoryId === budget.categoryId)?.usd ?? 0;
      return {
        budget,
        category,
        spentUsd,
        limitUsd: budget.limitUsd,
        remainingUsd: round2(budget.limitUsd - spentUsd),
        progress: budget.limitUsd > 0 ? spentUsd / budget.limitUsd : 0,
      };
    })
    .filter((x): x is BudgetStatus => x !== null)
    .sort((a, b) => b.progress - a.progress);
}

/* ───────────────────────────── Serie de patrimonio ───────────────────────────── */

export interface NetWorthPoint {
  key: string;
  label: string;
  valueUsd: number;
}

/** Valor del patrimonio al cierre de los últimos N meses (el último punto es el valor actual). */
export function netWorthSeries(
  db: Pick<AppData, 'accounts' | 'cards' | 'fx' | 'txns'>,
  months = 6,
  now = new Date(),
): NetWorthPoint[] {
  const current = totalUsd(db);
  const points: NetWorthPoint[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = i === 0 ? now : endOfMonth(monthDate);
    let futureDelta = 0;
    for (const txn of db.txns) {
      if (new Date(txn.date) > end) futureDelta += txnSignedUsd(db, txn);
    }
    points.push({
      key: monthKey(monthDate),
      label: shortMonth(monthDate),
      valueUsd: round2(current - futureDelta),
    });
  }
  return points;
}

/* ───────────────────────────── Insights ───────────────────────────── */

export interface Insight {
  tone: 'good' | 'warn' | 'info';
  icon: 'spark' | 'trend' | 'alert';
  text: string;
}

export function insights(
  db: Pick<AppData, 'accounts' | 'cards' | 'fx' | 'txns' | 'budgets' | 'categories'>,
  now = new Date(),
): Insight[] {
  const out: Insight[] = [];
  const monthStart = startOfMonth(now);
  const current = summarize(db, monthStart, endOfMonth(now));
  const prevMonth = addMonths(monthStart, -1);
  const prevEnd = new Date(prevMonth.getFullYear(), prevMonth.getMonth(), Math.min(now.getDate(), 28), 23, 59, 59, 999);
  const previous = summarize(db, prevMonth, prevEnd);
  const usd = (v: number) => fmtUsd(v, 'USD', db.fx);

  const top = current.byCategory[0];
  if (top) {
    out.push({
      tone: top.pct > 40 ? 'warn' : 'info',
      icon: 'spark',
      text: `**${categoryName(db, top.categoryId)}** concentra el ${num(top.pct, 0)} % de tus gastos del mes (${usd(top.usd)}).`,
    });
  }

  if (previous.expenseUsd > 0 && current.expenseUsd > 0) {
    const delta = ((current.expenseUsd - previous.expenseUsd) / previous.expenseUsd) * 100;
    if (Math.abs(delta) >= 3) {
      out.push({
        tone: delta < 0 ? 'good' : 'warn',
        icon: 'trend',
        text: `Vas **${num(Math.abs(delta), 0)} % ${delta < 0 ? 'menos' : 'más'}** que el mes pasado a esta misma fecha.`,
      });
    }
  }

  if (current.feesUsd > 0) {
    out.push({
      tone: 'good',
      icon: 'spark',
      text: `Has cobrado **${usd(current.feesUsd)}** en comisiones este mes (${current.feeCount} ${current.feeCount === 1 ? 'cobro' : 'cobros'}).`,
    });
  }

  const tightBudget = budgetStatuses(db, now).find((b) => b.progress >= 0.85);
  if (tightBudget) {
    out.push({
      tone: tightBudget.progress >= 1 ? 'warn' : 'info',
      icon: 'alert',
      text: `Presupuesto de **${tightBudget.category.name}**: ${usd(tightBudget.spentUsd)} de ${usd(tightBudget.limitUsd)} (${num(tightBudget.progress * 100, 0)} %).`,
    });
  }

  if (!out.length) {
    out.push({
      tone: 'info',
      icon: 'spark',
      text: 'Registra tus movimientos para recibir insights sobre tus finanzas.',
    });
  }
  return out;
}

/* ───────────────────────────── Filtros e historial ───────────────────────────── */

export type PeriodKey = 'month' | 'lastMonth' | '30d' | '7d' | 'all' | 'custom';

export const PERIOD_OPTIONS: { id: PeriodKey; label: string }[] = [
  { id: 'month', label: 'Este mes' },
  { id: 'lastMonth', label: 'Mes pasado' },
  { id: '30d', label: '30 días' },
  { id: '7d', label: '7 días' },
  { id: 'all', label: 'Todo' },
];

export function periodRange(
  period: PeriodKey,
  now = new Date(),
  custom?: { from?: string; to?: string },
): { from: Date; to: Date } {
  switch (period) {
    case 'month':
      return { from: startOfMonth(now), to: endOfMonth(now) };
    case 'lastMonth': {
      const start = addMonths(startOfMonth(now), -1);
      return { from: start, to: endOfMonth(start) };
    }
    case '30d':
      return { from: startOfDay(addDays(now, -29)), to: endOfDay(now) };
    case '7d':
      return { from: startOfDay(addDays(now, -6)), to: endOfDay(now) };
    case 'custom':
      return {
        from: custom?.from ? startOfDay(new Date(`${custom.from}T00:00:00`)) : new Date(0),
        to: custom?.to ? endOfDay(new Date(`${custom.to}T00:00:00`)) : endOfDay(now),
      };
    case 'all':
    default:
      return { from: new Date(0), to: endOfDay(now) };
  }
}

export interface TxnFilters {
  period: PeriodKey;
  from?: string;
  to?: string;
  type: 'all' | TxnType;
  sourceId: string;
  categoryId: string;
  profileId: string;
  search: string;
}

export const EMPTY_FILTERS: TxnFilters = {
  period: 'month',
  type: 'all',
  sourceId: '',
  categoryId: '',
  profileId: '',
  search: '',
};

export function filterTxns(
  db: Pick<AppData, 'accounts' | 'cards' | 'fx' | 'txns' | 'categories'>,
  filters: TxnFilters,
  now = new Date(),
): Txn[] {
  const range = periodRange(filters.period, now, { from: filters.from, to: filters.to });
  const map = sourceMap(db);
  const query = normalizeText(filters.search);

  return db.txns
    .filter((txn) => {
      const d = new Date(txn.date);
      if (d < range.from || d > range.to) return false;
      if (filters.type !== 'all' && txn.type !== filters.type) return false;
      if (filters.sourceId && !txn.movements.some((m) => m.sourceId === filters.sourceId)) return false;
      if (filters.profileId) {
        const belongs = txn.movements.some((m) => map.get(m.sourceId)?.profileId === filters.profileId);
        if (!belongs) return false;
      }
      if (filters.categoryId) {
        if (txn.categoryId !== filters.categoryId) return false;
      }
      if (query) {
        const haystack = normalizeText(
          [
            txn.title,
            txn.note ?? '',
            categoryName(db, txn.categoryId),
            ...txn.movements.map((m) => map.get(m.sourceId)?.name ?? ''),
            String(txnUsd(db, txn)),
          ].join(' '),
        );
        if (!haystack.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const diff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (diff !== 0) return diff;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export interface DayGroup {
  key: string;
  date: Date;
  items: Txn[];
  flowUsd: number;
}

export function groupTxnsByDay(
  db: Pick<AppData, 'accounts' | 'cards' | 'fx'>,
  txns: Txn[],
): DayGroup[] {
  const groups = new Map<string, DayGroup>();
  for (const txn of txns) {
    const date = new Date(txn.date);
    const key = dayKey(date);
    let group = groups.get(key);
    if (!group) {
      group = { key, date, items: [], flowUsd: 0 };
      groups.set(key, group);
    }
    group.items.push(txn);
    group.flowUsd = round2(group.flowUsd + txnSignedUsd(db, txn));
  }
  return [...groups.values()].sort((a, b) => b.date.getTime() - a.date.getTime());
}

/* ───────────────────────────── Comisiones ───────────────────────────── */

/** Comisión en USD para una regla dado un monto base en USD. */
export function commissionUsd(
  db: Pick<AppData, 'fx'>,
  rule: Pick<FeeRule, 'percent' | 'fixed' | 'fixedCurrency'>,
  baseUsd: number,
): number {
  const variable = (Math.max(0, baseUsd) * Math.max(0, rule.percent)) / 100;
  const fixed = toUsd(Math.max(0, rule.fixed), rule.fixedCurrency, db.fx);
  return round2(variable + fixed);
}

/** Convierte una comisión en USD a la moneda de la cuenta destino. */
export function feeAmountForDestination(
  db: Pick<AppData, 'accounts' | 'cards' | 'fx'>,
  feeUsd: number,
  destinationSourceId: string,
): number {
  const dest = sourceById(db, destinationSourceId);
  if (!dest) return round2(feeUsd);
  const perUnit = usdPerUnit(dest.currency, db.fx);
  if (!perUnit) return round2(feeUsd);
  return round2(feeUsd / perUnit);
}

export interface CommissionSummary {
  totalUsd: number;
  count: number;
  byRule: { ruleId: string; name: string; usd: number; count: number }[];
}

export function commissionSummary(
  db: Pick<AppData, 'accounts' | 'cards' | 'fx' | 'txns' | 'feeRules'>,
  from: Date,
  to: Date,
): CommissionSummary {
  let total = 0;
  let count = 0;
  const groups = new Map<string, { usd: number; count: number; name?: string }>();
  for (const txn of db.txns) {
    if (txn.type !== 'fee') continue;
    const d = new Date(txn.date);
    if (d < from || d > to) continue;
    const value = txnUsd(db, txn);
    total += value;
    count += 1;
    const key = txn.feeRuleId || 'sin-regla';
    const prev = groups.get(key) ?? { usd: 0, count: 0, name: txn.title.replace(/^Comisión( cobrada)?\s*·?\s*/i, '') };
    groups.set(key, { ...prev, usd: prev.usd + value, count: prev.count + 1 });
  }
  const byRule = [...groups.entries()]
    .map(([ruleId, g]) => ({
      ruleId,
      name: db.feeRules.find((r) => r.id === ruleId)?.name ?? (g.name || 'Otras comisiones'),
      usd: round2(g.usd),
      count: g.count,
    }))
    .sort((a, b) => b.usd - a.usd);
  return { totalUsd: round2(total), count, byRule };
}

/** Monto que llega a la cuenta destino en una transferencia entre monedas. */
export function transferTargetAmount(
  db: Pick<AppData, 'accounts' | 'cards' | 'fx'>,
  fromId: string,
  toId: string,
  amountFrom: number,
): number {
  const from = sourceById(db, fromId);
  const to = sourceById(db, toId);
  if (!from || !to) return 0;
  return convertBetween(amountFrom, from.currency, to.currency, db.fx);
}

/** Tasa de cambio implícita entre dos fuentes (para mostrar en el formulario). */
export function transferRate(
  db: Pick<AppData, 'accounts' | 'cards' | 'fx'>,
  fromId: string,
  toId: string,
): { from: string; to: string; rate: number } | null {
  const from = sourceById(db, fromId);
  const to = sourceById(db, toId);
  if (!from || !to || from.currency === to.currency) return null;
  return {
    from: from.currency,
    to: to.currency,
    rate: convertBetween(1, from.currency, to.currency, db.fx),
  };
}

/** Etiqueta legible del tipo de transacción. */
export function txnTypeLabel(type: TxnType): string {
  switch (type) {
    case 'expense':
      return 'Gasto';
    case 'income':
      return 'Ingreso';
    case 'transfer':
      return 'Transferencia';
    default:
      return 'Comisión';
  }
}
