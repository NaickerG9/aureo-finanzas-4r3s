import { describe, expect, it } from 'vitest';
import { buildBlankData, buildDemoData } from '../src/lib/seed';
import {
  activeSources,
  budgetStatuses,
  commissionSummary,
  commissionUsd,
  filterTxns,
  netWorthSeries,
  profileTotalUsd,
  sourceBalance,
  sourceById,
  summarize,
  totalUsd,
  txnSignedUsd,
  txnUsd,
} from '../src/lib/finance';
import { fmt, fromUsd, parseAmount, convertBetween, toUsd } from '../src/lib/money';
import { exportBackup, importBackup, txnsToCsv } from '../src/lib/backup';
import { EMPTY_FILTERS } from '../src/lib/finance';

const NOW = new Date(2026, 11, 22, 15, 30, 0); // 22 dic 2026, 3:30 pm

describe('money', () => {
  it('formatea montos por moneda', () => {
    expect(fmt(1234.5, 'USD')).toBe('$1.234,50');
    expect(fmt(-12.5, 'USD')).toBe('-$12,50');
    expect(fmt(1234567.89, 'VES')).toBe('Bs 1.234.567,89');
    expect(fmt(9.99, 'USDT')).toBe('USDT 9,99');
    expect(fmt(10, 'USD', { signed: true })).toBe('+$10,00');
  });

  it('interpreta montos escritos a mano', () => {
    expect(parseAmount('1.234,56')).toBe(1234.56);
    expect(parseAmount('1,234.56')).toBe(1234.56);
    expect(parseAmount('12,5')).toBe(12.5);
    expect(parseAmount('12.50')).toBe(12.5);
    expect(parseAmount('$ 40')).toBe(40);
    expect(parseAmount('1.234.567')).toBe(1234567);
    expect(parseAmount('')).toBe(0);
    expect(parseAmount('abc')).toBe(0);
  });

  it('convierte usando la valoración configurada', () => {
    const data = buildBlankData('Luis', NOW);
    const fx = data.fx;
    // 1 USD = 948,4638 Bs (BCV)
    expect(toUsd(948.4638, 'VES', fx)).toBeCloseTo(1, 6);
    expect(convertBetween(100, 'USD', 'VES', fx)).toBeCloseTo(94846.38, 2);
    // Vista Bs BCV vs Bs Binance
    expect(fromUsd(10, 'USD', fx)).toBe(10);
    expect(fromUsd(10, 'BCV', fx)).toBeCloseTo(9484.64, 2);
    expect(fromUsd(10, 'BINANCE', fx)).toBe(10905);
    // Si se valora a Binance, el saldo en Bs se convierte a Binance
    const fxBin = { ...fx, valuation: 'binance' as const };
    expect(toUsd(1090.5, 'VES', fxBin)).toBeCloseTo(1, 6);
  });
});

describe('datos demo', () => {
  const db = buildDemoData('Luis', NOW);

  it('genera perfiles, cuentas, tarjetas y movimientos', () => {
    expect(db.profiles.map((p) => p.name)).toEqual(['Luis', 'Nai', 'Negocio 4R3S']);
    expect(db.accounts.length).toBeGreaterThanOrEqual(6);
    expect(db.cards.length).toBeGreaterThanOrEqual(3);
    expect(db.txns.length).toBeGreaterThan(150);
    expect(db.feeRules.length).toBe(4);
    expect(db.budgets.length).toBe(7);
    for (const t of db.txns) {
      expect(new Date(t.date).getTime()).toBeLessThanOrEqual(NOW.getTime() + 1000);
    }
  });

  it('no deja cuentas de débito o efectivo en negativo', () => {
    for (const s of activeSources(db)) {
      const bal = sourceBalance(s, db.txns);
      if (s.kind === 'card' && s.cardType === 'credit') {
        expect(bal).toBeLessThan(0); // tiene deuda
        expect(Math.abs(bal)).toBeLessThan(s.creditLimit ?? 0);
      } else {
        expect(bal, `${s.name} quedó en ${bal}`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('el patrimonio total es positivo y coincide con la suma por perfil', () => {
    const total = totalUsd(db);
    expect(total).toBeGreaterThan(1000);
    const sum = db.profiles.reduce((acc, p) => acc + profileTotalUsd(db, p.id), 0);
    expect(sum).toBeCloseTo(total, 1);
    // Luis tiene saldo positivo
    expect(profileTotalUsd(db, 'p-luis')).toBeGreaterThan(500);
    expect(profileTotalUsd(db, 'p-nai')).toBeGreaterThan(100);
  });

  it('los saldos cuadran con saldo inicial + movimientos', () => {
    const binance = sourceById(db, 'a-binance')!;
    const flow = db.txns.flatMap((t) => t.movements).filter((m) => m.sourceId === 'a-binance').reduce((a, m) => a + m.amount, 0);
    expect(sourceBalance(binance, db.txns)).toBeCloseTo(420 + flow, 2);
  });

  it('resumen del mes: ingresos, gastos y comisiones coherentes', () => {
    const month = summarize(db, new Date(2026, 11, 1), new Date(2026, 11, 31, 23, 59, 59));
    expect(month.incomeUsd).toBeGreaterThan(0);
    expect(month.expenseUsd).toBeGreaterThan(0);
    expect(month.feesUsd).toBeGreaterThan(0);
    expect(month.byCategory.length).toBeGreaterThan(2);
    expect(month.byCategory.reduce((a, c) => a + c.usd, 0)).toBeCloseTo(month.expenseUsd, 1);
    expect(month.byCategory[0].pct).toBeGreaterThan(month.byCategory[1].pct);
  });

  it('la serie de patrimonio termina en el total actual', () => {
    const series = netWorthSeries(db, 6, NOW);
    expect(series).toHaveLength(6);
    expect(series[5].valueUsd).toBeCloseTo(totalUsd(db), 1);
    expect(series[0].label).toBe('jul');
  });

  it('los presupuestos tienen progreso calculado', () => {
    const statuses = budgetStatuses(db, NOW);
    expect(statuses).toHaveLength(7);
    for (const b of statuses) {
      expect(b.limitUsd).toBeGreaterThan(0);
      expect(b.progress).toBeGreaterThanOrEqual(0);
    }
  });

  it('filtra movimientos por periodo, tipo, fuente y texto', () => {
    const monthTxns = filterTxns(db, { ...EMPTY_FILTERS, period: 'month' }, NOW);
    expect(monthTxns.length).toBeGreaterThan(10);
    const sales = filterTxns(db, { ...EMPTY_FILTERS, period: 'all', type: 'income', search: 'venta pos' }, NOW);
    expect(sales.length).toBeGreaterThan(20);
    expect(sales.every((t) => t.title.toLowerCase().includes('venta pos'))).toBe(true);
    const luisOnly = filterTxns(db, { ...EMPTY_FILTERS, period: 'all', profileId: 'p-nai' }, NOW);
    expect(luisOnly.length).toBeGreaterThan(5);
    const naiSources = new Set(activeSources(db).filter((s) => s.profileId === 'p-nai').map((s) => s.id));
    for (const t of luisOnly) {
      expect(t.movements.some((m) => naiSources.has(m.sourceId))).toBe(true);
    }
    const food = filterTxns(db, { ...EMPTY_FILTERS, period: 'all', categoryId: 'cat-food' }, NOW);
    expect(food.length).toBeGreaterThan(10);
    expect(food.every((t) => t.categoryId === 'cat-food')).toBe(true);
  });

  it('calcula comisiones y valor neto de transacciones', () => {
    const rule = db.feeRules[0]; // 3%
    expect(commissionUsd(db, rule, 100)).toBe(3);
    const retiro = db.feeRules[1]; // 2.5% + 0.50
    expect(commissionUsd(db, retiro, 100)).toBe(3);
    const summary = commissionSummary(db, new Date(2026, 0, 1), new Date(2026, 11, 31));
    expect(summary.count).toBeGreaterThan(10);
    expect(summary.totalUsd).toBeGreaterThan(50);
    const expense = db.txns.find((t) => t.type === 'expense')!;
    expect(txnSignedUsd(db, expense)).toBeLessThan(0);
    expect(txnUsd(db, expense)).toBeGreaterThan(0);
    const transfer = db.txns.find((t) => t.type === 'transfer')!;
    expect(txnSignedUsd(db, transfer)).toBe(0);
    expect(txnUsd(db, transfer)).toBeGreaterThan(0);
  });

  it('el respaldo de ida y vuelta conserva los datos y no filtra la API key', () => {
    const withKey = { ...db, settings: { ...db.settings, ai: { ...db.settings.ai, provider: 'gemini' as const, apiKey: 'SECRETA' } } };
    const json = exportBackup(withKey);
    expect(json).not.toContain('SECRETA');
    const { data, warnings } = importBackup(json);
    expect(data.txns.length).toBe(db.txns.length);
    expect(data.settings.ai.apiKey).toBe('');
    expect(data.profiles.length).toBe(3);
    const clean = importBackup(json);
    expect(clean.warnings).toEqual([]);
    // Si un respaldo externo trae una API key, se avisa y se descarta
    const unsafe = JSON.parse(json);
    unsafe.data.settings.ai.apiKey = 'SECRETA';
    const restored = importBackup(JSON.stringify(unsafe));
    expect(restored.warnings.length).toBe(1);
    expect(restored.data.settings.ai.apiKey).toBe('');
    expect(() => importBackup('{"foo": 1}')).toThrow();
    expect(() => importBackup('no es json')).toThrow();
  });

  it('exporta CSV de movimientos', () => {
    const csv = txnsToCsv(db);
    const lines = csv.split('\r\n').filter(Boolean);
    expect(lines[0]).toContain('Fecha,Tipo,Concepto');
    expect(lines.length).toBe(db.txns.length + 1);
  });
});
