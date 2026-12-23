import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { round2 } from './money';

export interface BinanceRateResult {
  /** Bolívares por USDT (precio P2P de Binance en Venezuela). */
  usd: number;
  source: 'binance' | 'respaldo';
  /** Precio mínimo/máximo observado en el libro P2P, si está disponible. */
  ask?: number;
  bid?: number;
}

const BINANCE_P2P_URL = 'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search';

async function fetchJsonWithTimeout(url: string, ms: number, init?: RequestInit): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** 1) CriptoYa publica el P2P de Binance (USDT/VES) con CORS abierto. */
async function fromCriptoYa(): Promise<BinanceRateResult | null> {
  try {
    const data = (await fetchJsonWithTimeout('https://criptoya.com/api/binancep2p/usdt/ves/1', 9000)) as {
      ask?: number;
      bid?: number;
    };
    const ask = Number(data?.ask);
    const bid = Number(data?.bid);
    const valid = [ask, bid].filter((v) => Number.isFinite(v) && v > 0);
    if (!valid.length) return null;
    const avg = round2(valid.reduce((a, b) => a + b, 0) / valid.length);
    return {
      usd: avg,
      source: 'binance',
      ask: Number.isFinite(ask) && ask > 0 ? ask : undefined,
      bid: Number.isFinite(bid) && bid > 0 ? bid : undefined,
    };
  } catch {
    return null;
  }
}

/** 2) API pública del libro P2P de Binance (funciona en la app nativa, sin CORS). */
async function fromBinanceP2P(): Promise<BinanceRateResult | null> {
  const body = {
    asset: 'USDT',
    fiat: 'VES',
    tradeType: 'BUY',
    page: 1,
    rows: 5,
    payTypes: [],
    countries: [],
  };
  try {
    let data: unknown = null;
    if (Capacitor.isNativePlatform()) {
      const res = await CapacitorHttp.post({
        url: BINANCE_P2P_URL,
        headers: { 'Content-Type': 'application/json' },
        data: body,
        connectTimeout: 12000,
        readTimeout: 15000,
      });
      data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    } else {
      data = await fetchJsonWithTimeout(BINANCE_P2P_URL, 9000, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    }
    const rows = ((data as { data?: { adv?: { price?: string } }[] })?.data ?? [])
      .map((row) => Number(row?.adv?.price))
      .filter((v) => Number.isFinite(v) && v > 0);
    if (!rows.length) return null;
    return {
      usd: round2(rows.reduce((a, b) => a + b, 0) / rows.length),
      source: 'binance',
    };
  } catch {
    return null;
  }
}

/** 3) Respaldo: DolarAPI publica el promedio paralelo del mercado. */
async function fromDolarApiParalelo(): Promise<BinanceRateResult | null> {
  try {
    const data = (await fetchJsonWithTimeout('https://ve.dolarapi.com/v1/dolares', 8000)) as {
      fuente?: string;
      promedio?: number | null;
    }[];
    const usd = Number(data.find((d) => d.fuente === 'paralelo')?.promedio);
    if (Number.isFinite(usd) && usd > 0) return { usd, source: 'respaldo' };
  } catch {
    /* sin respaldo */
  }
  return null;
}

/**
 * Precio del dólar en Binance (USDT/VES P2P).
 * Orden: CriptoYa → Binance P2P directo → DolarAPI paralelo (respaldo).
 */
export async function fetchBinanceRate(): Promise<BinanceRateResult> {
  const criptoya = await fromCriptoYa();
  if (criptoya) return criptoya;
  const direct = await fromBinanceP2P();
  if (direct) return direct;
  const fallback = await fromDolarApiParalelo();
  if (fallback) return fallback;
  throw new Error('No se pudo obtener el precio de Binance.');
}
