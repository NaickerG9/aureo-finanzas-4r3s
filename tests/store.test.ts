import { describe, expect, it } from 'vitest';
import { mainModule } from './helpers';
import { sourceBalance, sourceById, totalUsd } from '../src/lib/finance';

const NOW = new Date(2026, 11, 22, 15, 30, 0);

describe('acciones del store', () => {
  it('onboarding: demo conserva perfiles y el modo en blanco queda vacío', async () => {
    const { useStore } = await mainModule();
    useStore.getState().completeOnboarding({ userName: 'Luis', demo: true });
    expect(useStore.getState().profiles).toHaveLength(3);
    expect(useStore.getState().txns.length).toBeGreaterThan(100);
    expect(useStore.getState().settings.onboarded).toBe(true);

    useStore.getState().completeOnboarding({ userName: 'Ana', demo: false });
    expect(useStore.getState().profiles.map((p) => p.name)).toEqual(['Ana']);
    expect(useStore.getState().txns).toHaveLength(0);
    expect(useStore.getState().accounts).toHaveLength(0);
    expect(useStore.getState().settings.onboarded).toBe(true);
  });

  it('registra un gasto con comisión, lo edita y lo elimina junto a su comisión', async () => {
    const { useStore } = await mainModule();
    const s = useStore.getState();
    const initialCard = sourceBalance(sourceById(s, 'c-binance-card')!, s.txns);
    const initialBinance = sourceBalance(sourceById(s, 'a-binance')!, s.txns);

    const id = s.saveTxn(null, {
      type: 'expense',
      date: NOW.toISOString(),
      title: 'Prueba de gasto',
      categoryId: 'cat-food',
      note: 'nota',
      movements: [{ sourceId: 'c-binance-card', amount: -50 }],
      fee: { ruleId: 'r-recarga', label: 'Comisión · Recarga Binance', amountUsd: 1.5, destinationSourceId: 'a-binance' },
    });

    let state = useStore.getState();
    const main = state.txns.find((t) => t.id === id)!;
    expect(main.type).toBe('expense');
    expect(main.linkedTxnId).toBeTruthy();
    const fee = state.txns.find((t) => t.id === main.linkedTxnId)!;
    expect(fee.type).toBe('fee');
    expect(fee.categoryId).toBe('cat-fee');
    expect(fee.movements[0]).toEqual({ sourceId: 'a-binance', amount: 1.5 });
    expect(fee.feeRuleId).toBe('r-recarga');
    expect(sourceBalance(sourceById(state, 'c-binance-card')!, state.txns)).toBeCloseTo(initialCard - 50, 2);
    expect(sourceBalance(sourceById(state, 'a-binance')!, state.txns)).toBeCloseTo(initialBinance + 1.5, 2);

    // Editar: cambia monto y comisión → no debe duplicar la comisión anterior
    state.saveTxn(id, {
      type: 'expense',
      date: NOW.toISOString(),
      title: 'Prueba editada',
      categoryId: 'cat-food',
      movements: [{ sourceId: 'a-cash', amount: -20 }],
      fee: { ruleId: 'r-recarga', label: 'Comisión · Recarga Binance', amountUsd: 0.6, destinationSourceId: 'a-binance' },
    });
    state = useStore.getState();
    expect(state.txns.filter((t) => t.linkedTxnId === id)).toHaveLength(1);
    const edited = state.txns.find((t) => t.id === id)!;
    expect(edited.title).toBe('Prueba editada');
    expect(edited.movements).toEqual([{ sourceId: 'a-cash', amount: -20 }]);
    const newFee = state.txns.find((t) => t.id === edited.linkedTxnId)!;
    expect(newFee.movements[0].amount).toBe(0.6);
    expect(sourceBalance(sourceById(state, 'c-binance-card')!, state.txns)).toBeCloseTo(initialCard, 2);

    // Eliminar: se va también su comisión
    state.deleteTxn(id);
    state = useStore.getState();
    expect(state.txns.some((t) => t.id === id)).toBe(false);
    expect(state.txns.some((t) => t.id === newFee.id)).toBe(false);
    expect(sourceBalance(sourceById(state, 'a-binance')!, state.txns)).toBeCloseTo(initialBinance, 2);
  });

  it('las transferencias entre monedas mueven ambos saldos y no alteran el patrimonio', async () => {
    const { useStore } = await mainModule();
    const s = useStore.getState();
    const before = totalUsd(s);
    const banescoBefore = sourceBalance(sourceById(s, 'a-banesco')!, s.txns);
    s.saveTxn(null, {
      type: 'transfer',
      date: NOW.toISOString(),
      title: 'Venta USDT a Banesco',
      movements: [
        { sourceId: 'a-binance', amount: -100 },
        { sourceId: 'a-banesco', amount: 100 * s.fx.bcv.usd },
      ],
    });
    const state = useStore.getState();
    expect(totalUsd(state)).toBeCloseTo(before, 1);
    expect(sourceBalance(sourceById(state, 'a-banesco')!, state.txns)).toBeCloseTo(banescoBefore + 100 * s.fx.bcv.usd, 2);
  });

  it('crea y edita cuentas interpretando el saldo actual como saldo deseado', async () => {
    const { useStore } = await mainModule();
    const s = useStore.getState();
    const accId = s.saveAccount({ name: 'Prueba', profileId: 'p-luis', type: 'wallet', currency: 'USD', initialBalance: 100, color: '#C9963C', icon: 'wallet' });
    s.saveTxn(null, { type: 'expense', date: NOW.toISOString(), title: 'Gasto', categoryId: 'cat-food', movements: [{ sourceId: accId, amount: -10 }] });
    let state = useStore.getState();
    expect(sourceBalance(sourceById(state, accId)!, state.txns)).toBe(90);

    // Al editar con saldo actual 150 → saldo inicial pasa a 160 y el saldo actual queda en 150
    state.saveAccount({ name: 'Prueba', profileId: 'p-luis', type: 'wallet', currency: 'USD', initialBalance: 150, color: '#C9963C', icon: 'wallet' }, accId);
    state = useStore.getState();
    expect(sourceBalance(sourceById(state, accId)!, state.txns)).toBe(150);
    expect(sourceById(state, accId)!.initialBalance).toBe(160);

    // No se puede eliminar con movimientos: se archiva y sale de los totales
    const totalBefore = totalUsd(state);
    expect(state.deleteSource(accId)).toBe('archived');
    state = useStore.getState();
    expect(totalUsd(state)).toBeCloseTo(totalBefore - 150, 2);
    expect(state.txns.some((t) => t.movements.some((m) => m.sourceId === accId))).toBe(true);

    // Una cuenta sin movimientos se elimina de verdad
    const tmpId = state.saveAccount({ name: 'Temporal', profileId: 'p-luis', type: 'cash', currency: 'USD', initialBalance: 5, color: '#C9963C', icon: 'banknote' });
    expect(useStore.getState().deleteSource(tmpId)).toBe('deleted');
    expect(sourceById(useStore.getState(), tmpId)).toBeUndefined();
  });

  it('perfiles: valida eliminación y permite crear/editar', async () => {
    const { useStore } = await mainModule();
    let s = useStore.getState();
    expect(s.deleteProfile('p-luis').ok).toBe(false); // tiene cuentas
    const pid = s.saveProfile({ name: 'Sobrino', color: '#3B82C4', emoji: '★', relation: 'Familia' });
    s = useStore.getState();
    expect(s.profiles.find((p) => p.id === pid)?.name).toBe('Sobrino');
    s.saveProfile({ name: 'Sobrino II', color: '#3B82C4' }, pid);
    expect(useStore.getState().deleteProfile(pid).ok).toBe(true);
    expect(useStore.getState().profiles.some((p) => p.id === pid)).toBe(false);
  });

  it('reglas de comisión, presupuestos y tasas', async () => {
    const { useStore } = await mainModule();
    let s = useStore.getState();
    const rid = s.saveFeeRule({ name: 'Regla test', percent: 4, fixed: 1, fixedCurrency: 'USD', trigger: 'otro', destinationSourceId: 'a-cash', active: true });
    s = useStore.getState();
    expect(s.feeRules.find((r) => r.id === rid)?.percent).toBe(4);
    s.saveFeeRule({ name: 'Regla editada', percent: 2, fixed: 0, fixedCurrency: 'USD', trigger: 'otro', destinationSourceId: 'a-cash', active: false }, rid);
    expect(useStore.getState().feeRules.find((r) => r.id === rid)?.name).toBe('Regla editada');
    s.deleteFeeRule(rid);
    expect(useStore.getState().feeRules.some((r) => r.id === rid)).toBe(false);

    const beforeBudgets = useStore.getState().budgets.length;
    s.setBudget('cat-food', 500);
    expect(useStore.getState().budgets.find((b) => b.categoryId === 'cat-food')?.limitUsd).toBe(500);
    s.setBudget('cat-education', 75);
    expect(useStore.getState().budgets.length).toBe(beforeBudgets + 1);
    s.removeBudget('cat-education');
    expect(useStore.getState().budgets.length).toBe(beforeBudgets);

    s.setAiSettings({ provider: 'gemini', model: 'gemini-2.5-flash-lite', apiKey: 'k' });
    s.setSettings({ baseDisplay: 'BCV', theme: 'dark', userName: 'Luis A.' });
    s.updateFx({ bcv: { usd: 960.5, source: 'manual' }, binance: { usd: 1100 }, valuation: 'binance' });
    s = useStore.getState();
    expect(s.settings.ai.provider).toBe('gemini');
    expect(s.settings.baseDisplay).toBe('BCV');
    expect(s.fx.bcv.usd).toBe(960.5);
    expect(s.fx.bcv.usd).toBe(960.5);
    expect(s.fx.bcv.eur).toBeGreaterThan(1000); // se conserva el resto
    expect(s.fx.binance.usd).toBe(1100);
    expect(s.fx.valuation).toBe('binance');
  });

  it('resetAll deja la app en primer uso', async () => {
    const { useStore } = await mainModule();
    useStore.getState().resetAll();
    const s = useStore.getState();
    expect(s.settings.onboarded).toBe(false);
    expect(s.profiles).toHaveLength(0);
    expect(s.txns).toHaveLength(0);
    expect(s.categories.length).toBeGreaterThan(10);
  });
});
