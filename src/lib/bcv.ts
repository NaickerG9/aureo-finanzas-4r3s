import { Capacitor, CapacitorHttp } from '@capacitor/core';

/**
 * Tasas oficiales del BCV.
 *
 * Lógica portada de `bcv_api.html` del proyecto original (4R3S Inventory):
 *  1. Descarga el HTML de bcv.org.ve (y su página de tipo de cambio).
 *  2. Extrae los bloques <div id="dolar"> y <div id="euro">.
 *  3. Normaliza el formato numérico venezolano (1.234,5678 → 1234.5678).
 *
 * Transporte según plataforma:
 *  - Android/iOS (Capacitor): petición nativa (sin CORS).
 *  - Desarrollo web: proxy `/api/bcv` de Vite → bcv.org.ve.
 *  - Web producción: proxies CORS públicos y, si fallan, respaldo en DolarAPI
 *    (que publica la misma tasa oficial del BCV).
 */

export interface BcvRatesResult {
  usd: number | null;
  eur: number | null;
  source: 'bcv' | 'respaldo';
}

/** Normaliza montos del BCV: "948,46380000" o "1.015,2072" → número. */
export function normalizarTasaBcv(valor: unknown): number | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.replace(/\s+/g, '').replace(/\./g, '').replace(/,/, '.');
  const numero = Number(limpio);
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

/** Extrae la tasa de un bloque `<div id="dolar|euro">…<strong>VALOR</strong>` del HTML del BCV. */
export function extraerDeBloque(html: string, bloqueId: 'dolar' | 'euro' | string): number | null {
  const patron = new RegExp(
    `<div\\s+id=["']${bloqueId}["'][\\s\\S]*?<strong[^>]*>\\s*([0-9]{1,3}(?:[.,][0-9]{2,8})+)`,
    'i',
  );
  const match = html.match(patron);
  if (!match) return null;
  return normalizarTasaBcv(match[1]);
}

export function parseBcvHtml(html: string): { usd: number | null; eur: number | null } {
  return {
    usd: extraerDeBloque(html, 'dolar'),
    eur: extraerDeBloque(html, 'euro'),
  };
}

const BCV_PAGES = [
  'https://www.bcv.org.ve/',
  'https://www.bcv.org.ve/estadisticas/tipo-cambio-de-referencia-smc',
];

async function fetchWithTimeout(url: string, ms: number, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchHtmlNative(url: string): Promise<string | null> {
  try {
    const res = await CapacitorHttp.get({
      url,
      headers: { Accept: 'text/html,application/xhtml+xml' },
      connectTimeout: 15000,
      readTimeout: 20000,
    });
    if (res.status >= 200 && res.status < 300 && typeof res.data === 'string') return res.data;
  } catch {
    /* sin conexión o bloqueado */
  }
  return null;
}

async function fetchHtml(url: string): Promise<string | null> {
  // 1) App nativa (Android/iOS): sin restricciones CORS.
  if (Capacitor.isNativePlatform()) {
    const html = await fetchHtmlNative(url);
    if (html && html.includes('id="dolar"')) return html;
  }

  // 2) Desarrollo web: el proxy de Vite reenvía a bcv.org.ve (igual que el programa original).
  if (import.meta.env.DEV) {
    try {
      const proxied = url.replace('https://www.bcv.org.ve', '/api/bcv');
      const res = await fetchWithTimeout(proxied, 12000, { headers: { Accept: 'text/html' } });
      if (res.ok) {
        const html = await res.text();
        if (html.includes('id="dolar"')) return html;
      }
    } catch {
      /* seguimos con los proxies públicos */
    }
  }

  // 3) Web de producción: proxies CORS públicos (pueden fallar según el momento).
  const proxies = [
    (u: string) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    (u: string) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
    (u: string) => `https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(u)}`,
  ];
  for (const proxy of proxies) {
    try {
      const res = await fetchWithTimeout(proxy(url), 3500, { headers: { Accept: 'text/html' } });
      if (!res.ok) continue;
      const html = await res.text();
      if (html.includes('id="dolar"')) return html;
    } catch {
      /* siguiente proxy */
    }
  }
  return null;
}

interface DolarApiItem {
  fuente?: string;
  promedio?: number | null;
}

async function fetchFallback(): Promise<BcvRatesResult | null> {
  try {
    const [dolaresRes, eurosRes] = await Promise.all([
      fetchWithTimeout('https://ve.dolarapi.com/v1/dolares', 8000),
      fetchWithTimeout('https://ve.dolarapi.com/v1/euros', 8000),
    ]);
    const dolares = (await dolaresRes.json()) as DolarApiItem[];
    const euros = eurosRes.ok ? ((await eurosRes.json()) as DolarApiItem[]) : [];
    const usd = Number(dolares.find((d) => d.fuente === 'oficial')?.promedio);
    const eur = Number(euros.find((e) => e.fuente === 'oficial')?.promedio);
    if (Number.isFinite(usd) && usd > 0) {
      return { usd, eur: Number.isFinite(eur) && eur > 0 ? eur : null, source: 'respaldo' };
    }
  } catch {
    /* sin respaldo */
  }
  return null;
}

/**
 * Obtiene las tasas oficiales online, igual que `obtener_tasas_en_linea()`
 * del programa original, con respaldo automático.
 */
export async function fetchBcvRates(): Promise<BcvRatesResult> {
  for (const url of BCV_PAGES) {
    const html = await fetchHtml(url);
    if (!html) continue;
    const { usd, eur } = parseBcvHtml(html);
    if (usd) return { usd, eur, source: 'bcv' };
  }
  const fallback = await fetchFallback();
  if (fallback) return fallback;
  throw new Error('No se pudieron obtener las tasas del BCV.');
}
