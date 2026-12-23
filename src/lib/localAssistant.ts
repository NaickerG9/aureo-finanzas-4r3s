import type { AppData, Category, Profile, Source, Txn } from './types';
import {
  activeSources,
  addMonths,
  budgetStatuses,
  categoryName,
  commissionSummary,
  creditDebtUsd,
  endOfDay,
  endOfMonth,
  formatDayMonth,
  primarySource,
  profileTotalUsd,
  sourceBalance,
  sourceById,
  sourceKindLabel,
  startOfDay,
  startOfMonth,
  startOfWeek,
  summarize,
  totalUsd,
  txnMovements,
  txnSignedUsd,
  txnUsd,
  type Summary,
} from './finance';
import { fmt, num, parseAmount, usdPerUnit } from './money';
import { addDays, normalizeText } from './utils';

export interface LocalAnswer {
  text: string;
  matched: boolean;
  intent: string;
}

/* ─────────────────────────── utilidades ─────────────────────────── */

const GENERIC_SOURCE_TOKENS = new Set(['cuenta', 'cuentas', 'tarjeta', 'tarjetas', 'banco', 'bancos', 'dinero', 'saldo']);

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasPhrase(text: string, phrase: string): boolean {
  return new RegExp(`(^|[^a-z0-9])${escapeRegex(phrase)}($|[^a-z0-9])`).test(text);
}

function matchByTokens(normalizedQuestion: string, name: string, skip: Set<string>, minLen = 3): boolean {
  const tokens = normalizeText(name)
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= minLen && !skip.has(t));
  return tokens.some((t) => hasPhrase(normalizedQuestion, t));
}

export function findTargets(db: AppData, normalizedQuestion: string): { profiles: Profile[]; sources: Source[] } {
  const n = normalizedQuestion;
  const profiles = db.profiles.filter((p) => matchByTokens(n, p.name, new Set(), 3));
  const sources = activeSources(db).filter(
    (s) =>
      matchByTokens(n, s.name, GENERIC_SOURCE_TOKENS, 3) ||
      (s.kind === 'account' && !!s.provider && matchByTokens(n, s.provider, GENERIC_SOURCE_TOKENS, 4)) ||
      (s.kind === 'card' && matchByTokens(n, s.issuer, GENERIC_SOURCE_TOKENS, 4)),
  );
  return { profiles, sources };
}

const CATEGORY_HINTS: { id: string; hints: string[] }[] = [
  { id: 'cat-food', hints: ['comida', 'comer', 'alimentacion', 'mercado', 'supermercado', 'restaurante'] },
  { id: 'cat-transport', hints: ['transporte', 'gasolina', 'taxi', 'carro', 'peaje'] },
  { id: 'cat-services', hints: ['servicios', 'internet', 'luz', 'electricidad', 'telefono'] },
  { id: 'cat-home', hints: ['hogar', 'casa'] },
  { id: 'cat-leisure', hints: ['ocio', 'entretenimiento', 'cine', 'streaming', 'salidas'] },
  { id: 'cat-health', hints: ['salud', 'medico', 'farmacia', 'medicina'] },
  { id: 'cat-education', hints: ['educacion', 'estudio', 'universidad', 'curso'] },
  { id: 'cat-shopping', hints: ['compras', 'compra'] },
  { id: 'cat-pets', hints: ['mascotas', 'mascota', 'perro', 'gato'] },
  { id: 'cat-gifts', hints: ['regalos', 'regalo'] },
  { id: 'cat-fees-paid', hints: ['comisiones pagadas', 'cargos'] },
];

export function findCategories(db: AppData, normalizedQuestion: string): Category[] {
  const ids = new Set<string>();
  for (const c of db.categories) {
    if (c.kind !== 'expense') continue;
    const nameNorm = normalizeText(c.name);
    if (nameNorm.length >= 4 && hasPhrase(normalizedQuestion, nameNorm)) ids.add(c.id);
  }
  for (const h of CATEGORY_HINTS) {
    if (h.hints.some((hint) => hasPhrase(normalizedQuestion, hint))) {
      if (db.categories.some((c) => c.id === h.id)) ids.add(h.id);
    }
  }
  return db.categories.filter((c) => ids.has(c.id));
}

export interface PeriodInfo {
  key: string;
  /** "este mes", "ayer"... para redactar */
  phrase: string;
  from: Date;
  to: Date;
}

export function detectPeriod(n: string, now: Date): PeriodInfo {
  if (/mes pasado|mes anterior|ultimo mes cerrado/.test(n)) {
    const start = addMonths(startOfMonth(now), -1);
    return { key: 'lastMonth', phrase: 'el mes pasado', from: start, to: endOfMonth(start) };
  }
  if (/semana pasada/.test(n)) {
    const thisWeek = startOfWeek(now);
    const from = addDays(thisWeek, -7);
    return { key: 'lastWeek', phrase: 'la semana pasada', from, to: endOfDay(addDays(from, 6)) };
  }
  if (/\bayer\b/.test(n)) {
    const from = startOfDay(addDays(now, -1));
    return { key: 'yesterday', phrase: 'ayer', from, to: endOfDay(from) };
  }
  if (/\bhoy\b/.test(n)) {
    return { key: 'today', phrase: 'hoy', from: startOfDay(now), to: endOfDay(now) };
  }
  if (/ultimos 30|ultimo mes|30 dias|treinta dias/.test(n)) {
    return { key: '30d', phrase: 'en los últimos 30 días', from: startOfDay(addDays(now, -29)), to: endOfDay(now) };
  }
  if (/esta semana|semana|ultimos 7|7 dias|siete dias/.test(n)) {
    return { key: 'week', phrase: 'esta semana', from: startOfWeek(now), to: endOfDay(now) };
  }
  if (/este ano|ano pasado|anual|todo el ano/.test(n)) {
    const year = /ano pasado/.test(n) ? now.getFullYear() - 1 : now.getFullYear();
    return {
      key: 'year',
      phrase: /ano pasado/.test(n) ? 'el año pasado' : 'este año',
      from: new Date(year, 0, 1, 0, 0, 0, 0),
      to: new Date(year, 11, 31, 23, 59, 59, 999),
    };
  }
  return { key: 'month', phrase: 'este mes', from: startOfMonth(now), to: endOfMonth(now) };
}

/* ─────────────────────────── formato ─────────────────────────── */

/** "$1.234,56 · Bs 1.170.000,00 al BCV · Bs 1.345.900,00 en Binance" */
export function fmtTriple(db: Pick<AppData, 'fx'>, usd: number): string {
  const neg = usd < 0;
  const abs = Math.abs(usd);
  const s = neg ? '-' : '';
  return `${s}${fmt(abs, 'USD')} · **${s}${fmt(abs * db.fx.bcv.usd, 'VES')}** al BCV · **${s}${fmt(abs * db.fx.binance.usd, 'VES')}** en Binance`;
}

function fmtSourceBalance(db: Pick<AppData, 'fx'>, source: Source, balance: number): string {
  if (source.currency === 'USD') return `${balance < 0 ? 'debe ' : ''}${fmt(Math.abs(balance), 'USD')}`;
  if (source.currency === 'USDT') return `${fmt(balance, 'USDT')} (≈ ${fmt(balance, 'USD')})`;
  const usd = balance * usdPerUnit(source.currency, db.fx);
  return `${fmt(balance, source.currency)} (≈ ${fmt(usd, 'USD')})`;
}

function scopeTxns(db: AppData, profileId?: string, categoryIds?: string[]): AppData {
  if (!profileId && (!categoryIds || !categoryIds.length)) return db;
  const map = new Map<string, Source>();
  for (const a of db.accounts) map.set(a.id, a);
  for (const c of db.cards) map.set(c.id, c);
  const txns = db.txns.filter((t) => {
    if (profileId && !t.movements.some((m) => map.get(m.sourceId)?.profileId === profileId)) return false;
    if (categoryIds && categoryIds.length) {
      if (t.type === 'transfer') return false;
      if (!t.categoryId || !categoryIds.includes(t.categoryId)) return false;
    }
    return true;
  });
  return { ...db, txns };
}

function profileName(db: Pick<AppData, 'profiles'>, id: string | undefined): string {
  return db.profiles.find((p) => p.id === id)?.name ?? 'Sin perfil';
}

function txnBullet(db: AppData, txn: Txn): string {
  const d = new Date(txn.date);
  const pctValue = txnSignedUsd(db, txn);
  const src = primarySource(db, txn);
  if (txn.type === 'transfer') {
    const ms = txnMovements(db, txn);
    const out = ms.find((m) => m.amount < 0);
    const inn = ms.find((m) => m.amount > 0);
    const parts = [
      out ? `${fmt(Math.abs(out.amount), out.source.currency)} desde ${out.source.name}` : '',
      inn ? `${fmt(inn.amount, inn.source.currency)} hacia ${inn.source.name}` : '',
    ].filter(Boolean);
    return `• ${formatDayMonth(d)} · ${txn.title} — ${parts.join(' → ')}`;
  }
  return `• ${formatDayMonth(d)} · ${txn.title} — **${pctValue >= 0 ? '+' : '-'}${fmt(Math.abs(pctValue), 'USD')}** (${src?.name ?? '—'})`;
}

function helpText(db: AppData): string {
  const firstProfile = db.profiles[0]?.name ?? 'Luis';
  const firstSource = activeSources(db)[0]?.name;
  const examples = [
    `«¿Cuánto saldo le queda a la cuenta de ${firstProfile}?»`,
    '«¿En qué gasté más este mes?»',
    '«Desglosa mis gastos de esta semana poco a poco»',
    '«¿Cuánto he cobrado en comisiones?»',
    firstSource ? `«¿Cuál es el saldo de ${firstSource}?»` : '«¿Cuánto tengo en total?»',
    '«¿Puedo gastar $50 en comida?»',
  ];
  return [
    'Puedo ayudarte con tus finanzas al instante. Prueba con:',
    ...examples.map((e) => `• ${e}`),
    '',
    'Si conectas una IA gratuita en **Ajustes → Asistente IA**, también podrás hacer preguntas abiertas.',
  ].join('\n');
}

function scopeLabel(db: AppData, profileId?: string, cats?: Category[]): string {
  const parts: string[] = [];
  if (profileId) parts.push(`de **${profileName(db, profileId)}**`);
  if (cats && cats.length) parts.push(`en **${cats.map((c) => c.name).join(', ')}**`);
  return parts.length ? ` ${parts.join(' ')}` : '';
}

/* ─────────────────────────── motor local ─────────────────────────── */

/**
 * Motor de respuestas local (0 tokens). Entiende las preguntas más frecuentes
 * en español venezolano y calcula todo con los datos reales de la app.
 */
export function answerLocally(question: string, db: AppData, now: Date = new Date()): LocalAnswer {
  const raw = String(question ?? '').trim();
  const n = normalizeText(raw);
  if (!n) return { text: helpText(db), matched: false, intent: 'help' };

  /* ── Saludos y ayuda ── */
  if (/^(hola|buenas|buen dia|buenos dias|buenas tardes|buenas noches|hey|epale|que tal)\b/.test(n)) {
    const total = totalUsd(db);
    const name = db.settings.userName || 'crack';
    return {
      text: `¡Hola, ${name}! 👋 Tu patrimonio hoy es **${fmtTriple(db, total)}**.\n\n¿Qué quieres revisar? Puedo darte saldos por perfil y cuenta, gastos, presupuestos o comisiones.`,
      matched: true,
      intent: 'greeting',
    };
  }
  if (/^(gracias|mil gracias|genial|perfecto|excelente)\b/.test(n)) {
    return { text: '¡Con gusto! Si quieres, revisamos otro número. ✦', matched: true, intent: 'thanks' };
  }
  if (/^(ayuda|help|que puedes hacer|que sabes|como funciona|que pregunto)/.test(n)) {
    return { text: helpText(db), matched: true, intent: 'help' };
  }

  /* ── ¿Me alcanza / puedo gastar? ── */
  if (/(puedo|puede|alcanza|alcanzo|me da).{0,24}(gastar|comprar|pagar)|me alcanza|alcanza para/.test(n)) {
    const amount = parseAmount((n.match(/(\d[\d.,]*)/) ?? [])[1] ?? '');
    const cats = findCategories(db, n);
    const liquid = Math.round((totalUsd(db) + creditDebtUsd(db)) * 100) / 100;
    const parts: string[] = [];
    if (amount > 0) {
      if (liquid >= amount) {
        parts.push(`Sí: tienes **${fmt(liquid, 'USD')}** disponibles sin contar crédito, así que **${fmt(amount, 'USD')}** cabe en tu saldo.`);
      } else {
        parts.push(`Con cuidado: tu saldo disponible (sin crédito) es **${fmt(liquid, 'USD')}** y quieres usar **${fmt(amount, 'USD')}**. Te faltarían **${fmt(amount - liquid, 'USD')}**.`);
      }
    } else {
      parts.push(`Tu saldo disponible sin contar tarjetas de crédito es **${fmt(liquid, 'USD')}** (${fmt(liquid * db.fx.bcv.usd, 'VES')} al BCV). Dime el monto y la categoría para revisarlo con tu presupuesto.`);
    }
    if (cats.length) {
      const status = budgetStatuses(db, now).find((b) => b.category.id === cats[0].id);
      if (status) {
        const remaining = status.remainingUsd;
        if (amount > 0) {
          if (amount <= remaining) {
            parts.push(`En **${status.category.name}** te quedan **${fmt(remaining, 'USD')}** de presupuesto este mes; después de este gasto quedarían **${fmt(remaining - amount, 'USD')}**.`);
          } else {
            parts.push(`En **${status.category.name}** solo te quedan **${fmt(remaining, 'USD')}** de presupuesto este mes (límite ${fmt(status.limitUsd, 'USD')}). Superarías el límite por **${fmt(amount - remaining, 'USD')}**.`);
          }
        } else {
          parts.push(`Presupuesto de **${status.category.name}**: ${fmt(status.spentUsd, 'USD')} gastados de ${fmt(status.limitUsd, 'USD')} (${num(status.progress * 100, 0)} %).`);
        }
      } else {
        parts.push(`No tienes un presupuesto definido para **${cats[0].name}**.`);
      }
    }
    return { text: parts.join('\n\n'), matched: true, intent: 'affordability' };
  }

  /* ── Comisiones ── */
  if (/comision|comisiones|cobre|cobrado|cobraste|cobrar|gane de comision/.test(n) && !/comisiones pagadas|cargos/.test(n)) {
    const period = detectPeriod(n, now);
    const summary = commissionSummary(db, period.from, period.to);
    const activeRules = db.feeRules.filter((r) => r.active);
    const lines: string[] = [];
    const partyLabel = period.key === 'week' ? `en lo que va de ${period.phrase}` : period.phrase;
    if (summary.count === 0) {
      lines.push(`No registré comisiones cobradas ${partyLabel}.`);
    } else {
      lines.push(`Comisiones cobradas ${partyLabel}: **${fmt(summary.totalUsd, 'USD')}** en ${summary.count} ${summary.count === 1 ? 'cobro' : 'cobros'} (≈ ${fmt(summary.totalUsd * db.fx.bcv.usd, 'VES')} al BCV).`);
      for (const r of summary.byRule.slice(0, 6)) {
        lines.push(`• ${r.name} — **${fmt(r.usd, 'USD')}** (${r.count} ${r.count === 1 ? 'vez' : 'veces'})`);
      }
    }
    if (/regla|reglas|que comisiones|cuales comisiones|como cobro|que cobro|tarifas/.test(n) || summary.count === 0) {
      if (activeRules.length) {
        lines.push('', '**Tus reglas activas:**');
        for (const r of activeRules) {
          const fixed = r.fixed > 0 ? ` + ${fmt(r.fixed, r.fixedCurrency)}` : '';
          const dest = sourceById(db, r.destinationSourceId)?.name ?? '—';
          lines.push(`• ${r.name}: ${num(r.percent, 2)} %${fixed} → ${dest}`);
        }
      } else {
        lines.push('', 'No tienes reglas de comisión activas. Créalas en **Comisiones**.');
      }
    }
    return { text: lines.join('\n'), matched: true, intent: 'commissions' };
  }

  /* ── Presupuestos ── */
  if (/presupuesto|presupuestos|limite de gasto|vas en|como voy con/.test(n) || (/(cuanto|que).{0,20}(me queda|queda).{0,20}(presupuesto|limite)/.test(n))) {
    const statuses = budgetStatuses(db, now);
    const cats = findCategories(db, n);
    const filtered = cats.length ? statuses.filter((b) => cats.some((c) => c.id === b.category.id)) : statuses;
    if (!filtered.length) {
      return {
        text: cats.length
          ? `No tienes presupuesto configurado para **${cats[0].name}**. Puedes crearlo desde Inicio → Presupuestos del mes.`
          : 'Aún no tienes presupuestos configurados. Créalos desde Inicio → Presupuestos del mes y te aviso cómo vas.',
        matched: true,
        intent: 'budgets',
      };
    }
    const lines: string[] = ['**Así vas este mes:**'];
    for (const b of filtered) {
      const p = Math.round(b.progress * 100);
      const state = b.progress >= 1 ? 'excedido' : b.progress >= 0.85 ? 'cerca del límite' : 'en orden';
      const tail =
        b.remainingUsd >= 0
          ? `quedan **${fmt(b.remainingUsd, 'USD')}**`
          : `excedido por **${fmt(-b.remainingUsd, 'USD')}**`;
      lines.push(`• **${b.category.name}**: ${fmt(b.spentUsd, 'USD')} de ${fmt(b.limitUsd, 'USD')} (${p} %, ${state}); ${tail}.`);
    }
    return { text: lines.join('\n'), matched: true, intent: 'budgets' };
  }

  /* ── Gastos ── */
  if (/gast|egres|se (me )?fue|en que se va|salidas de dinero|en que gaste/.test(n)) {
    const period = detectPeriod(n, now);
    const cats = findCategories(db, n);
    const { profiles } = findTargets(db, n);
    const profileId = profiles[0]?.id;
    const scoped = scopeTxns(db, profileId, cats.map((c) => c.id));
    const sum = summarize(scoped, period.from, period.to);
    const label = scopeLabel(db, profileId, cats);
    const when = /^en /.test(period.phrase) ? period.phrase : period.phrase;
    if (sum.expenseCount === 0) {
      return {
        text: `No hay gastos registrados ${label || 'en la app'} ${when === 'hoy' ? 'hoy' : `(${period.phrase})`}.`,
        matched: true,
        intent: 'expenses',
      };
    }
    const lines: string[] = [];
    const wantsList = /detalla|detalle|poco a poco|lista|cuales|desglosa|uno por uno|movimiento por movimiento/.test(n);
    const wantsTop = /en que gaste mas|mas gast|mayor gasto|donde se va|que categoria/.test(n);

    if (wantsTop) {
      const top = sum.byCategory[0];
      lines.push(`Lo que más pesó ${period.phrase}${label} fue **${categoryName(db, top.categoryId)}**: **${fmt(top.usd, 'USD')}** (${num(top.pct, 0)} % de ${fmt(sum.expenseUsd, 'USD')} en ${sum.expenseCount} movimientos).`);
    } else {
      lines.push(`Gastos ${period.phrase}${label}: **${fmt(sum.expenseUsd, 'USD')}** en ${sum.expenseCount} ${sum.expenseCount === 1 ? 'movimiento' : 'movimientos'}.`);
      lines.push(`Equivale a **${fmt(sum.expenseUsd * db.fx.bcv.usd, 'VES')}** al BCV o **${fmt(sum.expenseUsd * db.fx.binance.usd, 'VES')}** en Binance.`);
    }

    if (wantsList) {
      const items = scoped.txns
        .filter((t) => t.type === 'expense' && new Date(t.date) >= period.from && new Date(t.date) <= period.to)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      lines.push('', `**Poco a poco** (${Math.min(items.length, 8)} de ${items.length}):`);
      for (const t of items.slice(0, 8)) lines.push(txnBullet(db, t));
    } else {
      lines.push('', '**Por categoría:**');
      for (const c of sum.byCategory.slice(0, 6)) {
        lines.push(`• ${categoryName(db, c.categoryId)} — **${fmt(c.usd, 'USD')}** (${num(c.pct, 0)} %)`);
      }
      const budget = cats.length ? budgetStatuses(db, now).find((b) => b.category.id === cats[0].id) : undefined;
      if (budget) {
        lines.push(
          '',
          budget.remainingUsd >= 0
            ? `Presupuesto de ${budget.category.name}: te quedan **${fmt(budget.remainingUsd, 'USD')}** este mes.`
            : `Ojo: ${budget.category.name} está **${fmt(-budget.remainingUsd, 'USD')}** por encima del presupuesto.`,
        );
      }
    }
    return { text: lines.join('\n'), matched: true, intent: 'expenses' };
  }

  /* ── Ingresos ── */
  if (/ingres|gane|ganado|recibi|me entro|entradas de dinero/.test(n) && !/ingreso (a|de) (la )?cuenta/.test(n)) {
    const period = detectPeriod(n, now);
    const cats = findCategories(db, n);
    const { profiles } = findTargets(db, n);
    const scoped = scopeTxns(db, profiles[0]?.id, undefined);
    const sum = summarize(scoped, period.from, period.to);
    const label = scopeLabel(db, profiles[0]?.id, cats);
    if (sum.incomeCount === 0 && sum.feeCount === 0) {
      return { text: `No hay ingresos registrados ${period.phrase}${label}.`, matched: true, intent: 'income' };
    }
    const lines = [
      `Ingresos ${period.phrase}${label}: **${fmt(sum.incomeUsd, 'USD')}** en ${sum.incomeCount} ${sum.incomeCount === 1 ? 'movimiento' : 'movimientos'}.`,
      `(≈ ${fmt(sum.incomeUsd * db.fx.bcv.usd, 'VES')} al BCV · ${fmt(sum.incomeUsd * db.fx.binance.usd, 'VES')} en Binance)`,
    ];
    if (sum.feesUsd > 0) {
      lines.push(`Además cobraste **${fmt(sum.feesUsd, 'USD')}** en comisiones (${sum.feeCount} ${sum.feeCount === 1 ? 'cobro' : 'cobros'}).`);
    }
    const balance = Math.round((sum.incomeUsd + sum.feesUsd - sum.expenseUsd) * 100) / 100;
    lines.push(
      '',
      balance >= 0
        ? `Te quedó un flujo positivo de **${fmt(balance, 'USD')}** frente a gastos de ${fmt(sum.expenseUsd, 'USD')}.`
        : `Tus gastos (${fmt(sum.expenseUsd, 'USD')}) superaron lo que entró por **${fmt(-balance, 'USD')}**.`,
    );
    return { text: lines.join('\n'), matched: true, intent: 'income' };
  }

  /* ── Comparar perfiles ── */
  if (/quien (tiene|debe) mas|comparar|los perfiles|mis perfiles|resumen general|como estan las cuentas|como estan los perfiles/.test(n)) {
    const sorted = db.profiles
      .map((p) => ({ p, total: profileTotalUsd(db, p.id) }))
      .sort((a, b) => b.total - a.total);
    if (!sorted.length) return { text: 'Todavía no tienes perfiles creados.', matched: true, intent: 'profiles' };
    const lines = [`**Patrimonio total:** ${fmtTriple(db, totalUsd(db))}`, ''];
    for (const { p, total } of sorted) {
      lines.push(`• **${p.name}**: ${fmt(total, 'USD')} (${fmt(total * db.fx.bcv.usd, 'VES')} BCV)`);
    }
    return { text: lines.join('\n'), matched: true, intent: 'profiles' };
  }

  /* ── Movimientos recientes ── */
  if (/ultimos movimientos|movimientos recientes|ultimos registros|historial|que movimientos|muestrame los ultimos|ultimas transacciones/.test(n)) {
    const recent = [...db.txns].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 6);
    if (!recent.length) return { text: 'Aún no hay movimientos registrados.', matched: true, intent: 'recent' };
    return {
      text: ['**Tus últimos movimientos:**', ...recent.map((t) => txnBullet(db, t))].join('\n'),
      matched: true,
      intent: 'recent',
    };
  }

  /* ── Deuda de tarjetas (follow-up común) ── */
  if (/debo|deuda|cuanto debo|debo en (mis )?tarjetas?/.test(n) && /tarjeta|tarjetas|credito|deuda|debo/.test(n)) {
    const debt = creditDebtUsd(db);
    const creditCards = db.cards.filter((c) => c.cardType === 'credit' && !c.archived);
    if (creditCards.length === 0) {
      return { text: 'No tienes tarjetas de crédito registradas.', matched: true, intent: 'debt' };
    }
    const lines: string[] = [];
    if (debt > 0) {
      lines.push(`Tu deuda total en tarjetas de crédito es **${fmt(debt, 'USD')}** (≈ ${fmt(debt * db.fx.bcv.usd, 'VES')} BCV · ${fmt(debt * db.fx.binance.usd, 'VES')} Binance).`);
    } else {
      lines.push('No tienes deuda pendiente en tarjetas de crédito. ✦');
    }
    lines.push('');
    for (const c of creditCards) {
      const bal = sourceBalance(c, db.txns);
      const owed = bal < 0 ? Math.abs(bal) : 0;
      lines.push(`• **${c.name}**: ${owed > 0 ? `debes ${fmt(owed, 'USD')}` : 'al día'}${c.creditLimit ? ` (límite ${fmt(c.creditLimit, 'USD')})` : ''}`);
    }
    return { text: lines.join('\n'), matched: true, intent: 'debt' };
  }

  /* ── Follow-ups cortos: "en bolívares / y en bs" ── */
  if (/^(y )?(en )?(bolivares|bs|bolivar|binance|bcv|dolares|usd)(\?)?$/.test(n) || /cuanto es (eso )?en (bolivares|bs|binance|dolares)/.test(n)) {
    const total = totalUsd(db);
    return {
      text: `Tu patrimonio total equivale a **${fmt(total * db.fx.bcv.usd, 'VES')}** al BCV y **${fmt(total * db.fx.binance.usd, 'VES')}** en Binance (base ${fmt(total, 'USD')}).`,
      matched: true,
      intent: 'balance_fx',
    };
  }

  /* ── Follow-up "mes pasado" sin otro contexto ── */
  if (/^(y )?(el )?mes pasado(\?)?$/.test(n) || /^(y )?la semana pasada(\?)?$/.test(n)) {
    const period = detectPeriod(n, now);
    const sum = summarize(db, period.from, period.to);
    const lines = [
      `Resumen ${period.phrase}:`,
      `• Ingresos: **${fmt(sum.incomeUsd, 'USD')}**`,
      `• Gastos: **${fmt(sum.expenseUsd, 'USD')}**`,
      `• Comisiones cobradas: **${fmt(sum.feesUsd, 'USD')}**`,
    ];
    const balance = Math.round((sum.incomeUsd + sum.feesUsd - sum.expenseUsd) * 100) / 100;
    lines.push('', balance >= 0 ? `Flujo neto positivo: **${fmt(balance, 'USD')}**.` : `Flujo neto negativo: **${fmt(balance, 'USD')}**.`);
    return { text: lines.join('\n'), matched: true, intent: 'period_summary' };
  }

  /* ── Saldos / patrimonio ── */
  const looksLikeBalance =
    /saldo|patrimonio|disponible|total|cuanto (tiene|tienen|hay|queda|le queda|tengo|tenemos|es)|cuanto dinero|cuanto hay|como va (mi|el) (dinero|patrimonio)/.test(n);
  if (looksLikeBalance) {
    const { profiles, sources } = findTargets(db, n);
    const lines: string[] = [];

    if (profiles.length || sources.length) {
      for (const p of profiles) {
        const total = profileTotalUsd(db, p.id);
        lines.push(`**${p.name}** tiene **${fmtTriple(db, total)}** en total.`);
        const own = activeSources(db).filter((s) => s.profileId === p.id);
        if (own.length) {
          for (const s of own) {
            const bal = sourceBalance(s, db.txns);
            const extra = s.kind === 'card' && s.cardType === 'credit' ? ' · tarjeta de crédito' : '';
            lines.push(`• ${s.name}: **${fmtSourceBalance(db, s, bal)}**${extra}`);
          }
        } else {
          lines.push('• Sin cuentas ni tarjetas activas.');
        }
        lines.push('');
      }
      const matchedProfileIds = new Set(profiles.map((p) => p.id));
      const loose = sources.filter((s) => !matchedProfileIds.has(s.profileId) || !profiles.length);
      // Si el perfil ya se listó completo, no repetir sus fuentes.
      const alreadyListed = new Set(profiles.flatMap((p) => activeSources(db).filter((s) => s.profileId === p.id).map((s) => s.id)));
      const extraSources = loose.filter((s) => !alreadyListed.has(s.id));
      if (extraSources.length) {
        if (lines.length) lines.push('**Cuentas y tarjetas que coinciden:**');
        for (const s of extraSources) {
          const bal = sourceBalance(s, db.txns);
          const meta = s.kind === 'card' && s.cardType === 'credit' ? 'tarjeta de crédito' : sourceKindLabel(s).toLowerCase();
          lines.push(`• **${s.name}** (${profileName(db, s.profileId)}, ${meta}): **${fmtSourceBalance(db, s, bal)}**`);
        }
        lines.push('');
      }
      while (lines.length && lines[lines.length - 1] === '') lines.pop();
      return { text: lines.join('\n'), matched: true, intent: 'balance' };
    }

    const total = totalUsd(db);
    const debt = creditDebtUsd(db);
    const liquid = Math.round((total + debt) * 100) / 100;
    lines.push(`Tu patrimonio total es **${fmtTriple(db, total)}**.`);
    if (db.profiles.length) {
      lines.push('', '**Por perfil:**');
      for (const p of db.profiles) {
        const t = profileTotalUsd(db, p.id);
        lines.push(`• **${p.name}**: ${fmt(t, 'USD')} · ${fmt(t * db.fx.bcv.usd, 'VES')} BCV`);
      }
    }
    lines.push('', `Saldo líquido (sin contar crédito): **${fmt(liquid, 'USD')}**.`);
    if (debt > 0) lines.push(`Deuda en tarjetas de crédito: **${fmt(debt, 'USD')}**.`);
    lines.push('', 'Dime un perfil o una cuenta si quieres el detalle, por ejemplo: «saldo de la cuenta de ' + (db.profiles[0]?.name ?? 'Luis') + '».');
    return { text: lines.join('\n'), matched: true, intent: 'balance' };
  }

  /* ── Tarjetas ── */
  if (/tarjeta|tarjetas/.test(n) && /que tengo|cuales|mis tarjetas|lista|mostrar|ver/.test(n)) {
    const cards = db.cards.filter((c) => !c.archived);
    if (!cards.length) return { text: 'No tienes tarjetas registradas todavía. Puedes agregarlas en **Tarjetas**.', matched: true, intent: 'cards' };
    const lines = ['**Tus tarjetas:**'];
    for (const c of cards) {
      const bal = sourceBalance(c, db.txns);
      const owner = db.profiles.find((p) => p.id === c.profileId)?.name ?? 'Sin perfil';
      lines.push(`• **${c.name}** (${owner}) — ${fmtSourceBalance(db, c as any, bal)}`);
    }
    return { text: lines.join('\n'), matched: true, intent: 'cards' };
  }

  /* ── Cuentas ── */
  if (/cuenta|cuentas/.test(n) && /que tengo|cuales|mis cuentas|lista|mostrar|ver/.test(n) && !/saldo/.test(n)) {
    const accounts = db.accounts.filter((a) => !a.archived);
    if (!accounts.length) return { text: 'No tienes cuentas registradas todavía. Puedes agregarlas en **Cuentas**.', matched: true, intent: 'accounts' };
    const lines = ['**Tus cuentas:**'];
    for (const a of accounts) {
      const bal = sourceBalance(a, db.txns);
      const owner = db.profiles.find((p) => p.id === a.profileId)?.name ?? 'Sin perfil';
      lines.push(`• **${a.name}** (${owner}) — ${fmtSourceBalance(db, a as any, bal)}`);
    }
    return { text: lines.join('\n'), matched: true, intent: 'accounts' };
  }

  /* ── Resumen general / cómo voy ── */
  if (/resumen|como voy|como ando|como estoy|dame un resumen|panorama/.test(n)) {
    const period = detectPeriod(n, now);
    const sum = summarize(db, period.from, period.to);
    const total = totalUsd(db);
    const lines = [
      `**Panorama ${period.phrase}:**`,
      `• Patrimonio total: **${fmtTriple(db, total)}**`,
      `• Ingresos: **${fmt(sum.incomeUsd, 'USD')}**`,
      `• Gastos: **${fmt(sum.expenseUsd, 'USD')}**`,
      `• Comisiones: **${fmt(sum.feesUsd, 'USD')}**`,
    ];
    const net = Math.round((sum.incomeUsd + sum.feesUsd - sum.expenseUsd) * 100) / 100;
    lines.push('', net >= 0 ? `Flujo neto: **+${fmt(net, 'USD')}**.` : `Flujo neto: **${fmt(net, 'USD')}**.`);
    return { text: lines.join('\n'), matched: true, intent: 'summary' };
  }

  /* ── Sin coincidencia ── */
  return { text: helpText(db), matched: false, intent: 'help' };
}
