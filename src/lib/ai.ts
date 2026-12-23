import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { AiSettings, AppData } from './types';
import type { Summary } from './finance';
import { AI_PROVIDERS } from './defaults';
import {
  activeSources,
  addMonths,
  budgetStatuses,
  categoryName,
  creditDebtUsd,
  endOfMonth,
  netWorthSeries,
  primarySource,
  profileTotalUsd,
  sourceBalance,
  sourceById,
  sourceKindLabel,
  startOfMonth,
  summarize,
  totalUsd,
  txnMovements,
  txnSignedUsd,
  txnUsd,
} from './finance';
import { fmt, fmtUsd, round2, usdPerUnit } from './money';
import { answerLocally, fmtTriple } from './localAssistant';
import { normalizeText, truncate } from './utils';

export interface AssistantReply {
  text: string;
  via: 'local' | 'ia' | 'ia-fallback';
  provider: string;
  tokensEstimate: number;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export function isAiReady(ai: AiSettings): boolean {
  if (ai.provider === 'local') return false;
  if (ai.provider === 'ollama') return ai.ollamaUrl.trim().length > 0;
  return ai.apiKey.trim().length > 0;
}

export function providerBadge(ai: AiSettings): string {
  if (!isAiReady(ai)) return 'Local · 0 tokens';
  const meta = AI_PROVIDERS[ai.provider];
  return `${meta.label}${ai.model ? ` · ${ai.model}` : ''}`;
}

/* ─────────────────────────── Contexto compacto ─────────────────────────── */

function compactSummary(db: AppData, s: Summary): Record<string, unknown> {
  const porCategoria: Record<string, number> = {};
  for (const c of s.byCategory.slice(0, 7)) porCategoria[categoryName(db, c.categoryId)] = round2(c.usd);
  return {
    ingresosUsd: s.incomeUsd,
    gastosUsd: s.expenseUsd,
    comisionesCobradasUsd: s.feesUsd,
    porCategoria,
  };
}

function compactTxn(db: AppData, txn: (typeof db.txns)[number], now: Date): Record<string, unknown> {
  const date = new Date(txn.date);
  const base: Record<string, unknown> = {
    fecha: date.toISOString().slice(0, 10),
    tipo: txn.type,
    titulo: truncate(txn.title, 48),
  };
  if (txn.type === 'transfer') {
    const ms = txnMovements(db, txn);
    base.de = ms.find((m) => m.amount < 0)?.source.name;
    base.a = ms.find((m) => m.amount > 0)?.source.name;
    base.monto = fmt(Math.abs(ms.find((m) => m.amount < 0)?.amount ?? 0), ms.find((m) => m.amount < 0)?.source.currency ?? 'USD');
  } else {
    base.montoUsd = txnUsd(db, txn);
    base.fuente = primarySource(db, txn)?.name;
    base.categoria = categoryName(db, txn.categoryId);
  }
  if (now.getTime() - date.getTime() < 0) base.fecha = 'futuro';
  return base;
}

/** Contexto JSON que se envía a la IA. En modo ahorro solo incluye agregados. */
export function buildAiContext(db: AppData, ai: AiSettings, now: Date = new Date()): Record<string, unknown> {
  const full = ai.contextMode === 'full';
  const savings = ai.savingsMode;

  const perfiles = db.profiles.map((p) => ({
    nombre: p.name,
    totalUsd: profileTotalUsd(db, p.id),
    fuentes: activeSources(db)
      .filter((s) => s.profileId === p.id)
      .map((s) => {
        const balance = sourceBalance(s, db.txns);
        return {
          nombre: s.name,
          tipo: sourceKindLabel(s),
          moneda: s.currency,
          saldo: balance,
          saldoUsd: round2(balance * usdPerUnit(s.currency, db.fx)),
        };
      }),
  }));

  const monthStart = startOfMonth(now);
  const prevStart = addMonths(monthStart, -1);
  const current = summarize(db, monthStart, endOfMonth(now));
  const previous = summarize(db, prevStart, endOfMonth(prevStart));

  const presupuestos = budgetStatuses(db, now).map((b) => ({
    categoria: b.category.name,
    limiteUsd: b.limitUsd,
    gastadoUsd: b.spentUsd,
    restanteUsd: b.remainingUsd,
  }));

  const reglasComision = db.feeRules
    .filter((r) => r.active)
    .map((r) => ({
      nombre: r.name,
      porcentaje: r.percent,
      fijo: r.fixed,
      monedaFijo: r.fixedCurrency,
      destino: sourceById(db, r.destinationSourceId)?.name ?? '—',
    }));

  const ctx: Record<string, unknown> = {
    fechaHoy: now.toISOString().slice(0, 10),
    monedaBase: 'USD',
    tasas: {
      bcvBsPorUsd: round2(db.fx.bcv.usd),
      binanceBsPorUsdt: round2(db.fx.binance.usd),
      eurUsd: round2(db.fx.eurUsd),
    },
    patrimonioTotalUsd: totalUsd(db),
    saldoLiquidoSinCreditoUsd: round2(totalUsd(db) + creditDebtUsd(db)),
    deudaTarjetasCreditoUsd: creditDebtUsd(db),
    perfiles,
    presupuestos,
    reglasComision,
    mesActual: compactSummary(db, current),
    mesPasado: compactSummary(db, previous),
    seriePatrimonio: netWorthSeries(db, full ? 6 : 4, now).map((p) => (full ? { mes: p.key, usd: p.valueUsd } : p.valueUsd)),
  };

  if (!savings) {
    const recent = [...db.txns]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, full ? 14 : 8);
    ctx.ultimosMovimientos = recent.map((t) => compactTxn(db, t, now));
  }

  return ctx;
}

export function buildSystemPrompt(db: AppData, ai: AiSettings, now: Date = new Date()): string {
  const ctx = JSON.stringify(buildAiContext(db, ai, now));
  return [
    'Eres Áureo, el asistente financiero personal de la app Áureo (by 4R3S).',
    'Respondes en español venezolano: cercano, claro y profesional.',
    '',
    'REGLAS ESTRICTAS:',
    '- Usa EXCLUSIVAMENTE los datos de CONTEXTO_JSON. Nunca inventes cifras, cuentas, perfiles ni movimientos.',
    '- Si el contexto no alcanza para responder, dilo en una frase y sugiere qué revisar en la app.',
    '- Sé breve: máximo 110 palabras. Usa **negritas** para las cifras clave y viñetas que empiecen con "• ".',
    '- Montos en USD con formato venezolano ($1.234,56). Al dar un saldo, agrega su equivalente en bolívares al BCV y en Binance usando las tasas del contexto.',
    '- "Perfil" = persona o negocio (ej. Luis, Nai, Negocio 4R3S). "Fuente" = cuenta o tarjeta de un perfil.',
    '- "Comisiones cobradas" son ingresos por comisiones (no gastos). Las reglas de comisión indican % y cuenta destino.',
    '- El patrimonio total incluye tarjetas de crédito como deuda (saldo negativo). "Saldo líquido sin crédito" las excluye.',
    '- No inventes números de tarjeta, claves ni datos bancarios. No des órdenes de pago.',
    '',
    'CONTEXTO_JSON:',
    ctx,
  ].join('\n');
}

/* ─────────────────────────── Llamadas a proveedores ─────────────────────────── */

class AiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'AiError';
    this.status = status;
  }
}

function friendlyError(providerLabel: string, status: number | undefined, detail: string): string {
  if (status === 401 || status === 403) return `${providerLabel}: API key inválida o sin permisos.`;
  if (status === 429) return `${providerLabel}: límite de uso alcanzado. Espera un momento o cambia a modo local.`;
  if (status === 404) return `${providerLabel}: el modelo no existe o no está disponible. Revisa el nombre del modelo.`;
  const clean = detail.replace(/\s+/g, ' ').trim().slice(0, 140);
  if (clean) return `${providerLabel}: ${clean}`;
  return `No se pudo conectar con ${providerLabel}. Revisa tu conexión a internet.`;
}

interface HttpResult {
  status: number;
  data: unknown;
}

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
  fetchImpl: typeof fetch,
  native = true,
): Promise<HttpResult> {
  // En la app nativa (Android/iOS) se usa HTTP nativo para evitar CORS.
  if (native && Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.post({
      url,
      headers,
      data: body,
      connectTimeout: 20000,
      readTimeout: timeoutMs,
    });
    let data: unknown = res.data;
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch {
        /* se conserva el texto */
      }
    }
    return { status: res.status, data };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let data: unknown = text;
    try {
      data = JSON.parse(text);
    } catch {
      /* texto plano */
    }
    return { status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

function extractErrorMessage(data: unknown): string {
  if (typeof data === 'string') return data;
  const d = data as { error?: { message?: string } | string; message?: string } | null;
  if (!d) return '';
  if (typeof d.error === 'string') return d.error;
  if (d.error && typeof d.error === 'object' && typeof d.error.message === 'string') return d.error.message;
  if (typeof d.message === 'string') return d.message;
  return '';
}

async function callOpenAiCompatible(
  ai: AiSettings,
  system: string,
  turns: ChatTurn[],
  maxTokens: number,
  fetchImpl: typeof fetch,
): Promise<{ text: string; tokens?: number }> {
  const meta = AI_PROVIDERS[ai.provider];
  const model = ai.model.trim() || meta.defaultModel;
  let url: string;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (ai.provider === 'groq') {
    url = 'https://api.groq.com/openai/v1/chat/completions';
    headers.Authorization = `Bearer ${ai.apiKey.trim()}`;
  } else if (ai.provider === 'openrouter') {
    url = 'https://openrouter.ai/api/v1/chat/completions';
    headers.Authorization = `Bearer ${ai.apiKey.trim()}`;
    headers['HTTP-Referer'] = 'https://aureo.finanzas';
    headers['X-Title'] = 'Aureo Finanzas 4R3S';
  } else {
    const base = (ai.ollamaUrl.trim() || 'http://localhost:11434').replace(/\/+$/, '');
    url = `${base}/v1/chat/completions`;
  }
  const body = {
    model,
    messages: [{ role: 'system', content: system }, ...turns.map((t) => ({ role: t.role, content: t.content }))],
    temperature: 0.35,
    max_tokens: maxTokens,
    stream: false,
  };
  try {
    const { status, data } = await postJson(url, headers, body, 45000, fetchImpl);
    if (status < 200 || status >= 300) {
      throw new AiError(friendlyError(meta.label, status, extractErrorMessage(data)), status);
    }
    const d = data as {
      choices?: { message?: { content?: string | { text?: string }[] } }[];
      usage?: { total_tokens?: number };
    };
    const content = d?.choices?.[0]?.message?.content;
    const text =
      typeof content === 'string'
        ? content
        : Array.isArray(content)
          ? content.map((p) => p.text ?? '').join('')
          : '';
    if (!text.trim()) throw new Error(`${meta.label} no devolvió texto. Intenta de nuevo.`);
    return { text: text.trim(), tokens: d?.usage?.total_tokens };
  } catch (err) {
    if (err instanceof AiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AiError(`${meta.label}: la respuesta tardó demasiado (timeout).`);
    }
    throw new AiError(
      `No se pudo conectar con ${meta.label}. ${ai.provider === 'ollama' ? 'Verifica que Ollama esté encendido y permita CORS (OLLAMA_ORIGINS=*).' : 'Revisa tu conexión a internet.'}`,
    );
  }
}

async function callGemini(
  ai: AiSettings,
  system: string,
  turns: ChatTurn[],
  maxTokens: number,
  fetchImpl: typeof fetch,
): Promise<{ text: string; tokens?: number }> {
  const meta = AI_PROVIDERS.gemini;
  const model = ai.model.trim() || meta.defaultModel;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(ai.apiKey.trim())}`;
  const body = {
    system_instruction: { parts: [{ text: system }] },
    contents: turns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] })),
    generationConfig: { temperature: 0.35, maxOutputTokens: maxTokens },
  };
  try {
    const { status, data } = await postJson(url, { 'Content-Type': 'application/json' }, body, 45000, fetchImpl);
    if (status < 200 || status >= 300) {
      throw new AiError(friendlyError(meta.label, status, extractErrorMessage(data)), status);
    }
    const d = data as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
      usageMetadata?: { totalTokenCount?: number };
    };
    const text = (d?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
    if (!text) {
      const blocked = d?.promptFeedback?.blockReason;
      throw new Error(blocked ? `Respuesta bloqueada por seguridad (${blocked}).` : 'Gemini no devolvió texto. Intenta reformular.');
    }
    return { text, tokens: d?.usageMetadata?.totalTokenCount };
  } catch (err) {
    if (err instanceof AiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AiError('Google Gemini: la respuesta tardó demasiado (timeout).');
    }
    throw new AiError('No se pudo conectar con Google Gemini. Revisa tu conexión a internet y tu API key.');
  }
}

async function callModel(
  ai: AiSettings,
  system: string,
  turns: ChatTurn[],
  maxTokens: number,
  fetchImpl: typeof fetch,
): Promise<{ text: string; tokens?: number }> {
  if (ai.provider === 'gemini') return callGemini(ai, system, turns, maxTokens, fetchImpl);
  return callOpenAiCompatible(ai, system, turns, maxTokens, fetchImpl);
}

/* ─────────────────────────── API pública ─────────────────────────── */

/**
 * Pregunta al asistente. Si hay una IA configurada, la usa con contexto compacto;
 * si no, o si falla, responde el motor local (0 tokens, funciona offline).
 */
export async function askAssistant(
  question: string,
  db: AppData,
  now: Date = new Date(),
  fetchImpl: typeof fetch = fetch,
): Promise<AssistantReply> {
  const ai = db.settings.ai;
  const local = answerLocally(question, db, now);

  if (!isAiReady(ai)) {
    return { text: local.text, via: 'local', provider: AI_PROVIDERS[ai.provider].label, tokensEstimate: 0 };
  }

  const system = buildSystemPrompt(db, ai, now);
  const maxTurns = ai.savingsMode ? 2 : 6;
  const history = db.chat
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-maxTurns)
    .map((m) => ({ role: m.role, content: truncate(m.text, 900) }) as ChatTurn);
  const turns: ChatTurn[] = [...history, { role: 'user', content: question }];
  const estimated = Math.ceil((system.length + turns.reduce((s, t) => s + t.content.length, 0)) / 4);
  const providerLabel = AI_PROVIDERS[ai.provider].label;

  try {
    const res = await callModel(ai, system, turns, 420, fetchImpl);
    return {
      text: res.text,
      via: 'ia',
      provider: providerLabel,
      tokensEstimate: res.tokens ?? Math.ceil((system.length + turns.reduce((s, t) => s + t.content.length, 0) + res.text.length) / 4),
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'error desconocido';
    const prefix = `⚠️ ${reason}`;
    if (local.matched) {
      return {
        text: `${local.text}\n\n_${prefix} Respondí en modo local._`,
        via: 'ia-fallback',
        provider: providerLabel,
        tokensEstimate: 0,
      };
    }
    return {
      text: `${prefix}\n\nPuedes revisar tu API key y modelo en **Ajustes → Asistente IA**, o cambiar a **Asistente local** para respuestas sin consumo.`,
      via: 'ia-fallback',
      provider: providerLabel,
      tokensEstimate: 0,
    };
  }
}

/** Prueba rápida de conexión (pocos tokens) para el panel de Ajustes. */
export async function testAiConnection(
  ai: AiSettings,
  now: Date = new Date(),
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; message: string; latencyMs: number; tokens?: number }> {
  const meta = AI_PROVIDERS[ai.provider];
  if (!isAiReady(ai)) {
    return { ok: false, message: 'Configura tu API key (o la URL de Ollama) primero.', latencyMs: 0 };
  }
  const started = Date.now();
  try {
    const res = await callModel(ai, 'Eres un test de conexión. Responde exactamente: OK', [{ role: 'user', content: 'ping' }], 8, fetchImpl);
    return {
      ok: true,
      message: `Conexión correcta con ${meta.label} (${res.text.slice(0, 40)}).`,
      latencyMs: Date.now() - started,
      tokens: res.tokens,
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Error de conexión.', latencyMs: Date.now() - started };
  }
}

/** Contexto legible para depuración (no se muestra al usuario). */
export function contextDebugInfo(db: AppData, ai: AiSettings, now: Date = new Date()): { chars: number; approxTokens: number } {
  const system = buildSystemPrompt(db, ai, now);
  return { chars: system.length, approxTokens: Math.ceil(system.length / 4) };
}

export function formatUsdForChat(usd: number, db: AppData): string {
  return `${fmtUsd(usd, db.settings.baseDisplay, db.fx)} (${fmtTriple(db, usd)})`;
}

export { normalizeText };
