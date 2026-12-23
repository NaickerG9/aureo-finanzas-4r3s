import type { CurrencyCode, DisplayRate, FxState } from './types';
export { CURRENCIES } from './types';

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; name: string; long: string }> = {
  USD: { symbol: '$', name: 'Dólar', long: 'Dólar estadounidense' },
  VES: { symbol: 'Bs', name: 'Bolívar', long: 'Bolívar venezolano' },
  EUR: { symbol: '€', name: 'Euro', long: 'Euro' },
  USDT: { symbol: 'USDT', name: 'Tether', long: 'Tether (USDT)' },
};

export const DISPLAY_OPTIONS: { id: DisplayRate; label: string; short: string }[] = [
  { id: 'USD', label: 'USD', short: '$' },
  { id: 'BCV', label: 'Bs BCV', short: 'BCV' },
  { id: 'BINANCE', label: 'Bs Binance', short: 'Binance' },
];

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Cuántos USD vale 1 unidad de la moneda indicada. */
export function usdPerUnit(currency: CurrencyCode, fx: FxState): number {
  switch (currency) {
    case 'USD':
    case 'USDT':
      return 1;
    case 'VES': {
      const rate = fx.valuation === 'binance' ? fx.binance.usd : fx.bcv.usd;
      return rate > 0 ? 1 / rate : 0;
    }
    case 'EUR':
      return fx.eurUsd > 0 ? fx.eurUsd : 1;
    default:
      return 1;
  }
}

export function toUsd(amount: number, currency: CurrencyCode, fx: FxState): number {
  return amount * usdPerUnit(currency, fx);
}

/** Cuántos bolívares (o USD) vale 1 USD según la vista seleccionada. */
export function fxRate(display: DisplayRate, fx: FxState): number {
  if (display === 'BCV') return fx.bcv.usd;
  if (display === 'BINANCE') return fx.binance.usd;
  return 1;
}

export function displayCurrency(display: DisplayRate): CurrencyCode {
  return display === 'USD' ? 'USD' : 'VES';
}

/** Convierte un monto en USD a la vista seleccionada (USD / Bs BCV / Bs Binance). */
export function fromUsd(usd: number, display: DisplayRate, fx: FxState): number {
  return usd * fxRate(display, fx);
}

/** Convierte un monto de cualquier moneda a la vista seleccionada. */
export function convert(amount: number, from: CurrencyCode, display: DisplayRate, fx: FxState): number {
  return fromUsd(toUsd(amount, from, fx), display, fx);
}

/** Convierte entre dos monedas usando la valoración configurada. */
export function convertBetween(amount: number, from: CurrencyCode, to: CurrencyCode, fx: FxState): number {
  if (from === to) return round2(amount);
  return round2((amount * usdPerUnit(from, fx)) / usdPerUnit(to, fx));
}

export function displayLabel(display: DisplayRate): string {
  if (display === 'BCV') return 'Bs BCV';
  if (display === 'BINANCE') return 'Bs Binance';
  return 'USD';
}

export function displaySymbol(display: DisplayRate): string {
  return display === 'USD' ? '$' : 'Bs';
}

export function num(value: number, decimals = 2): string {
  const v = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(v);
  const factor = 10 ** decimals;
  const rounded = Math.round((abs + Number.EPSILON) * factor) / factor;
  return new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(rounded === 0 ? 0 : rounded);
}

export interface FmtOptions {
  decimals?: number;
  /** Muestra el signo + en valores positivos. */
  signed?: boolean;
}

/** Formatea un monto en su moneda original: $12,50 · Bs 1.234,56 · €8,00 · USDT 20,00 */
export function fmt(amount: number, currency: CurrencyCode, options: FmtOptions = {}): string {
  const { decimals = 2, signed = false } = options;
  const meta = CURRENCY_META[currency];
  const negative = amount < 0;
  const abs = num(Math.abs(amount), decimals);
  const space = meta.symbol.length > 1 ? ' ' : '';
  const sign = negative ? '-' : signed && amount > 0 ? '+' : '';
  return `${sign}${meta.symbol}${space}${abs}`;
}

/** Formatea un monto que ya está en USD, convirtiéndolo a la vista activa. */
export function fmtUsd(usd: number, display: DisplayRate, fx: FxState, options: FmtOptions = {}): string {
  return fmt(fromUsd(usd, display, fx), displayCurrency(display), options);
}

/** Formatea un monto en su moneda original llevándolo primero a la vista activa. */
export function fmtInView(
  amount: number,
  currency: CurrencyCode,
  display: DisplayRate,
  fx: FxState,
  options: FmtOptions = {},
): string {
  return fmt(convert(amount, currency, display, fx), displayCurrency(display), options);
}

/** Número compacto para ejes de gráficos: 1,2 mil · 3,4 M */
export function compactNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${num(value / 1_000_000, 1)} M`;
  if (abs >= 10_000) return `${num(value / 1_000, 0)} mil`;
  if (abs >= 1_000) return `${num(value / 1_000, 1)} mil`;
  return num(value, 0);
}

/**
 * Interpreta montos escritos por humanos:
 * "1.234,56" (es), "1,234.56" (en), "12,50", "12.50", "$ 40".
 */
export function parseAmount(input: string): number {
  let s = String(input ?? '').replace(/[^\d.,-]/g, '').trim();
  if (!s) return 0;
  const negative = s.startsWith('-');
  s = s.replace(/-/g, '');
  const hasDot = s.includes('.');
  const hasComma = s.includes(',');
  if (hasDot && hasComma) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (hasComma || hasDot) {
    const sep = hasComma ? ',' : '.';
    const parts = s.split(sep);
    const tail = parts[parts.length - 1];
    // "1.234" / "1.234.567" / "1,234,567" → separadores de miles
    if (parts.length > 1 && tail.length === 3) {
      s = parts.join('');
    } else if (parts.length > 2) {
      s = `${parts.slice(0, -1).join('')}.${tail}`;
    } else if (sep === ',') {
      s = s.replace(',', '.');
    }
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return 0;
  return negative ? -n : n;
}

/** Entrada editable: 1234.5 -> "1234,5" (coma decimal, sin separador de miles). */
export function amountToInput(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value) || value === 0) return '';
  const rounded = Math.round(value * 10 ** maxDecimals) / 10 ** maxDecimals;
  return String(rounded).replace('.', ',');
}

/** Porcentaje legible: 12,4 % */
export function pct(value: number, decimals = 1): string {
  return `${num(value, decimals)} %`;
}
