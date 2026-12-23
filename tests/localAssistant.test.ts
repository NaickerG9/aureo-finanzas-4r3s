import { describe, expect, it } from 'vitest';
import { buildDemoData } from '../src/lib/seed';
import { answerLocally } from '../src/lib/localAssistant';
import { profileTotalUsd, budgetStatuses, commissionSummary, totalUsd } from '../src/lib/finance';
import { fmt } from '../src/lib/money';

const NOW = new Date(2026, 11, 22, 15, 30, 0);
const db = buildDemoData('Luis', NOW);

describe('asistente local', () => {
  it('responde el saldo de la cuenta de Luis con desglose y conversiones', () => {
    const res = answerLocally('Dime cuánto saldo le queda a la cuenta de Luis', db, NOW);
    expect(res.matched).toBe(true);
    expect(res.intent).toBe('balance');
    const luisTotal = profileTotalUsd(db, 'p-luis');
    expect(res.text).toContain('**Luis**');
    expect(res.text).toContain(fmt(luisTotal, 'USD'));
    expect(res.text).toContain('al BCV');
    expect(res.text).toContain('en Binance');
    expect(res.text).toContain('Binance Luis');
    expect(res.text).toContain('Binance Card');
  });

  it('responde el saldo de Nai y de una cuenta específica', () => {
    const nai = answerLocally('¿Cuánto tiene Nai?', db, NOW);
    expect(nai.matched).toBe(true);
    expect(nai.text).toContain(fmt(profileTotalUsd(db, 'p-nai'), 'USD'));

    const banesco = answerLocally('cuál es el saldo de la cuenta Banesco', db, NOW);
    expect(banesco.matched).toBe(true);
    expect(banesco.text).toContain('Banesco');
    expect(banesco.text).toContain('Bs');
  });

  it('responde el patrimonio total cuando no se menciona un perfil', () => {
    const res = answerLocally('¿Cuánto tengo en total?', db, NOW);
    expect(res.matched).toBe(true);
    expect(res.intent).toBe('balance');
    expect(res.text).toContain(fmt(totalUsd(db), 'USD'));
    expect(res.text).toContain('Por perfil');
    expect(res.text).toContain('Deuda en tarjetas de crédito');
  });

  it('desglosa los gastos del mes por categoría', () => {
    const res = answerLocally('¿En qué gasté este mes?', db, NOW);
    expect(res.matched).toBe(true);
    expect(res.intent).toBe('expenses');
    expect(res.text).toContain('Gastos este mes');
    expect(res.text).toContain('Por categoría');
    expect(res.text).toContain('Comida');
  });

  it('describe los gastos poco a poco cuando se lo piden', () => {
    const res = answerLocally('Descríbeme los gastos de este mes poco a poco', db, NOW);
    expect(res.matched).toBe(true);
    expect(res.text).toContain('Poco a poco');
    expect(res.text).toContain('•');
    const bullets = res.text.split('\n').filter((l) => l.startsWith('• ') && l.includes('—'));
    expect(bullets.length).toBeGreaterThanOrEqual(5);
    expect(bullets.length).toBeLessThanOrEqual(8);
  });

  it('identifica en qué gastó más', () => {
    const res = answerLocally('¿En qué gasté más este mes?', db, NOW);
    expect(res.matched).toBe(true);
    expect(res.text).toContain('Lo que más pesó');
  });

  it('responde comisiones cobradas y reglas', () => {
    const res = answerLocally('¿Cuánto he cobrado en comisiones este mes y qué reglas tengo?', db, NOW);
    expect(res.matched).toBe(true);
    expect(res.intent).toBe('commissions');
    const summary = commissionSummary(db, new Date(2026, 11, 1), new Date(2026, 11, 31, 23, 59, 59));
    expect(res.text).toContain(fmt(summary.totalUsd, 'USD'));
    expect(res.text).toContain('Recarga Binance');
    expect(res.text).toContain('Retiro VNL');
    expect(res.text).toContain('Tus reglas activas');
  });

  it('responde presupuestos y capacidad de gasto', () => {
    const budgets = answerLocally('¿Cómo voy con mis presupuestos?', db, NOW);
    expect(budgets.matched).toBe(true);
    expect(budgets.intent).toBe('budgets');
    const statuses = budgetStatuses(db, NOW);
    expect(budgets.text).toContain(statuses[0].category.name);

    const affordSmall = answerLocally('¿Puedo gastar $5 en comida?', db, NOW);
    expect(affordSmall.matched).toBe(true);
    expect(affordSmall.intent).toBe('affordability');
    expect(affordSmall.text).toContain('Comida');
    expect(affordSmall.text).toContain('presupuesto');

    const affordHuge = answerLocally('¿Me alcanza para gastar $999.999?', db, NOW);
    expect(affordHuge.text).toContain('Te faltarían');
  });

  it('responde ingresos, perfiles, recientes y ayuda', () => {
    const income = answerLocally('¿Cuánto ingresé este mes?', db, NOW);
    expect(income.matched).toBe(true);
    expect(income.intent).toBe('income');
    expect(income.text).toContain('Ingresos este mes');

    const compare = answerLocally('¿Quién tiene más entre mis perfiles?', db, NOW);
    expect(compare.matched).toBe(true);
    expect(compare.text).toContain('Luis');

    const recent = answerLocally('Muéstrame los últimos movimientos', db, NOW);
    expect(recent.matched).toBe(true);
    expect(recent.intent).toBe('recent');

    const help = answerLocally('¿Qué puedes hacer?', db, NOW);
    expect(help.text).toContain('Puedo ayudarte');
    expect(help.text).toContain('Luis');

    const greeting = answerLocally('Hola', db, NOW);
    expect(greeting.matched).toBe(true);
    expect(greeting.intent).toBe('greeting');
  });

  it('no inventa respuestas ante preguntas desconocidas', () => {
    const res = answerLocally('¿Cuál es la capital de Francia?', db, NOW);
    expect(res.matched).toBe(false);
    expect(res.intent).toBe('help');
    expect(res.text).toContain('Puedo ayudarte');
  });
});
