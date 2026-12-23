import { describe, expect, it, vi } from 'vitest';
import { buildDemoData } from '../src/lib/seed';
import { askAssistant, buildAiContext, buildSystemPrompt, isAiReady, testAiConnection } from '../src/lib/ai';

const NOW = new Date(2026, 11, 22, 15, 30, 0);
const base = buildDemoData('Luis', NOW);

function withAi(patch: Partial<typeof base.settings.ai>) {
  return { ...base, settings: { ...base.settings, ai: { ...base.settings.ai, ...patch } } };
}

function okJson(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

describe('contexto para IA (bajo consumo de tokens)', () => {
  it('incluye perfiles, tasas, presupuestos, reglas y agregados', () => {
    const db = withAi({ contextMode: 'compact', savingsMode: false });
    const ctx = buildAiContext(db, db.settings.ai, NOW) as Record<string, any>;
    expect(ctx.monedaBase).toBe('USD');
    expect(ctx.tasas.bcvBsPorUsd).toBeCloseTo(948.46, 2);
    expect(ctx.tasas.binanceBsPorUsdt).toBe(1090.5);
    expect(ctx.perfiles).toHaveLength(3);
    expect(ctx.perfiles[0].nombre).toBe('Luis');
    expect(ctx.perfiles[0].fuentes.length).toBeGreaterThan(3);
    expect(ctx.presupuestos.length).toBe(7);
    expect(ctx.reglasComision.length).toBe(4);
    expect(ctx.mesActual.gastosUsd).toBeGreaterThan(0);
    expect(ctx.ultimosMovimientos).toHaveLength(8);
    expect(ctx.seriePatrimonio).toHaveLength(4);
  });

  it('el modo ahorro omite movimientos recientes y el modo completo amplía la serie', () => {
    const dbSavings = withAi({ savingsMode: true });
    const ctxSavings = buildAiContext(dbSavings, dbSavings.settings.ai, NOW) as Record<string, any>;
    expect(ctxSavings.ultimosMovimientos).toBeUndefined();

    const dbFull = withAi({ contextMode: 'full', savingsMode: false });
    const ctxFull = buildAiContext(dbFull, dbFull.settings.ai, NOW) as Record<string, any>;
    expect(ctxFull.ultimosMovimientos).toHaveLength(14);
    expect(ctxFull.seriePatrimonio).toHaveLength(6);
  });

  it('el prompt de sistema incluye el contexto y reglas anti-alucinación', () => {
    const prompt = buildSystemPrompt(base, base.settings.ai, NOW);
    expect(prompt).toContain('CONTEXTO_JSON');
    expect(prompt).toContain('Nunca inventes');
    expect(prompt).toContain('Binance Spot');
    expect(prompt.length).toBeLessThan(9000); // contexto realmente compacto
  });
});

describe('askAssistant', () => {
  it('sin IA configurada responde en modo local con 0 tokens', async () => {
    const fetchMock = vi.fn();
    const db = withAi({ provider: 'local', apiKey: '', model: 'aureo-local' });
    const res = await askAssistant('¿Cuánto saldo le queda a la cuenta de Luis?', db, NOW, fetchMock as unknown as typeof fetch);
    expect(res.via).toBe('local');
    expect(res.tokensEstimate).toBe(0);
    expect(res.text).toContain('Luis');
    expect(res.text).toContain('Binance Spot');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('con Gemini exige API key: sin key no llama a la red', async () => {
    const fetchMock = vi.fn();
    const db = withAi({ provider: 'gemini', model: 'gemini-2.5-flash-lite', apiKey: '' });
    expect(isAiReady(db.settings.ai)).toBe(false);
    const res = await askAssistant('¿Cuánto tengo?', db, NOW, fetchMock as unknown as typeof fetch);
    expect(res.via).toBe('local');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('llama a Gemini con system_instruction y el contexto', async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body.system_instruction.parts[0].text).toContain('CONTEXTO_JSON');
      expect(body.contents.at(-1).parts[0].text).toBe('¿Cuánto tiene Luis?');
      expect(body.generationConfig.maxOutputTokens).toBe(420);
      return okJson({
        candidates: [{ content: { parts: [{ text: '**Luis** tiene un buen saldo.' }] } }],
        usageMetadata: { totalTokenCount: 512 },
      });
    });
    const db = withAi({ provider: 'gemini', model: 'gemini-2.5-flash-lite', apiKey: 'AIza-test' });
    const res = await askAssistant('¿Cuánto tiene Luis?', db, NOW, fetchMock as unknown as typeof fetch);
    expect(res.via).toBe('ia');
    expect(res.text).toBe('**Luis** tiene un buen saldo.');
    expect(res.tokensEstimate).toBe(512);
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('models/gemini-2.5-flash-lite:generateContent');
    expect(url).toContain('key=AIza-test');
  });

  it('llama a proveedores compatibles con OpenAI (Ollama local) con el historial reciente', async () => {
    const history = [
      ...base.chat,
      { id: 'c1', role: 'user' as const, text: 'Hola', at: NOW.toISOString() },
      { id: 'c2', role: 'assistant' as const, text: '¡Hola! ¿Qué revisamos?', at: NOW.toISOString() },
      { id: 'c3', role: 'user' as const, text: '¿Y Nai?', at: NOW.toISOString() },
      { id: 'c4', role: 'assistant' as const, text: 'Nai tiene sus cuentas.', at: NOW.toISOString() },
    ];
    const db = { ...withAi({ provider: 'ollama', model: 'llama3.2:3b', ollamaUrl: 'http://localhost:11434/', savingsMode: false }), chat: history };
    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      expect(String(url)).toBe('http://localhost:11434/v1/chat/completions');
      const body = JSON.parse(String(init?.body));
      expect(body.model).toBe('llama3.2:3b');
      expect(body.messages[0].role).toBe('system');
      // Solo los últimos 6 mensajes del historial + la pregunta actual
      expect(body.messages).toHaveLength(1 + 4 + 1);
      expect(body.messages.at(-1)).toEqual({ role: 'user', content: '¿Cuánto tiene Nai?' });
      return okJson({ choices: [{ message: { content: 'Nai tiene **$300,00**.' } }], usage: { total_tokens: 300 } });
    });
    const res = await askAssistant('¿Cuánto tiene Nai?', db, NOW, fetchMock as unknown as typeof fetch);
    expect(res.via).toBe('ia');
    expect(res.text).toContain('Nai');
    expect(res.provider).toBe('Ollama (local)');
  });

  it('usa Groq con Authorization Bearer', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      expect(String(url)).toBe('https://api.groq.com/openai/v1/chat/completions');
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe('Bearer gsk_test');
      return okJson({ choices: [{ message: { content: 'Respuesta de Groq' } }], usage: { total_tokens: 200 } });
    });
    const db = withAi({ provider: 'groq', model: 'openai/gpt-oss-20b', apiKey: 'gsk_test' });
    const res = await askAssistant('Hola, ¿cómo voy?', db, NOW, fetchMock as unknown as typeof fetch);
    expect(res.via).toBe('ia');
    expect(res.text).toBe('Respuesta de Groq');
  });

  it('si la IA falla, responde en local y lo avisa (sin inventar)', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Invalid API key' } }), { status: 401 }));
    const db = withAi({ provider: 'openrouter', model: 'x/y:free', apiKey: 'sk-or-test' });
    const res = await askAssistant('¿Cuánto saldo le queda a la cuenta de Luis?', db, NOW, fetchMock as unknown as typeof fetch);
    expect(res.via).toBe('ia-fallback');
    expect(res.tokensEstimate).toBe(0);
    expect(res.text).toContain('API key inválida');
    expect(res.text).toContain('Respondí en modo local');
    expect(res.text).toContain('Binance Spot');
  });

  it('si la IA falla y la pregunta es abierta, sugiere revisar la configuración', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('network down');
    });
    const db = withAi({ provider: 'ollama', model: 'llama3.2:3b' });
    const res = await askAssistant('Escríbeme un poema', db, NOW, fetchMock as unknown as typeof fetch);
    expect(res.via).toBe('ia-fallback');
    expect(res.text).toContain('No se pudo conectar');
    expect(res.text).toContain('Ajustes → Asistente IA');
  });

  it('testAiConnection reporta éxito y fallos con claridad', async () => {
    const okFetch = vi.fn(async () => okJson({ choices: [{ message: { content: 'OK' } }], usage: { total_tokens: 12 } }));
    const dbOk = withAi({ provider: 'ollama', model: 'llama3.2:3b' });
    const ok = await testAiConnection(dbOk.settings.ai, NOW, okFetch as unknown as typeof fetch);
    expect(ok.ok).toBe(true);
    expect(ok.message).toContain('Conexión correcta');

    const badFetch = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'rate limited' } }), { status: 429 }));
    const dbBad = withAi({ provider: 'groq', model: 'x', apiKey: 'k' });
    const bad = await testAiConnection(dbBad.settings.ai, NOW, badFetch as unknown as typeof fetch);
    expect(bad.ok).toBe(false);
    expect(bad.message).toContain('límite de uso');

    const noKey = await testAiConnection(withAi({ provider: 'gemini', apiKey: '' }).settings.ai, NOW, okFetch as unknown as typeof fetch);
    expect(noKey.ok).toBe(false);
    expect(noKey.message).toContain('API key');
  });
});
