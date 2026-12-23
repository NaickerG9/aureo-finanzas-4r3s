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

function pickAvg(ask?: unknown, bid?: unknown): { usd: number; ask?: number; bid?: number } | null {
  const a = Number(ask);
  const b = Number(bid);
  const validAsk = Number.isFinite(a) && a > 0 ? a : undefined;
  const validBid = Number.isFinite(b) && b > 0 ? b : undefined;
  const values = [validAsk, validBid].filter((v): v is number => typeof v === 'number');
  if (!values.length) return null;
  // Promedio de compra/venta; referencia real de P2P.
  const usd = round2(values.reduce((s, v) => s + v, 0) / values.length);
  return { usd, ask: validAsk, bid: validBid };
}

/** 1) CriptoYa agregado USDT/VES (incluye binance). */
async function fromCriptoYaUsdt(): Promise<BinanceRateResult | null> {
  try {
    const data = (await fetchJsonWithTimeout('https://criptoya.com/api/usdt/ves/1', 9000)) as Record<string, any>;
    const binance = data?.binance;
    const picked = pickAvg(binance?.ask ?? binance?.totalAsk, binance?.bid ?? binance?.totalBid);
    if (picked) return { ...picked, source: 'binance' };
  } catch {
    /* siguiente */
  }
  return null;
}

/** 2) CriptoYa endpoint específico Binance P2P. */
async function fromCriptoYaP2P(): Promise<BinanceRateResult | null> {
  try {
    const data = (await fetchJsonWithTimeout('https://criptoya.com/api/binancep2p/usdt/ves/1', 9000)) as Record<string, any>;
    const picked = pickAvg(data?.ask ?? data?.totalAsk, data?.bid ?? data?.totalBid);
    if (picked) return { ...picked, source: 'binance' };
  } catch {
    /* siguiente */
  }
  return null;
}

/** 3) API pública del libro P2P de Binance (mejor en app nativa; en web puede fallar por CORS). */
async function fromBinanceP2P(): Promise<BinanceRateResult | null> {
  const body = {
    asset: 'USDT',
    fiat: 'VES',
    tradeType: 'SELL', // personas vendiendo USDT (referencia común "tasa Binance")
    page: 1,
    rows: 10,
    payTypes: [],
    countries: [],
    publisherType: null,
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
    // Promedio de las primeras ofertas visibles (más representativo que un único valor).
    const avg = round2(rows.reduce((a, b) => a + b, 0) / rows.length);
    return { usd: avg, source: 'binance' };
  } catch {
    return null;
  }
}

/** 4) Respaldo: DolarAPI paralelo. */
async function fromDolarApiParalelo(): Promise<BinanceRateResult | null> {
  try {
    const data = (await fetchJsonWithTimeout('https://ve.dolarapi.com/v1/dolares/paralelo', 8000)) as {
      promedio?: number | null;
      venta?: number | null;
    };
    const usd = Number(data?.promedio ?? data?.venta);
    if (Number.isFinite(usd) && usd > 0) return { usd, source: 'respaldo' };
  } catch {
    /* siguiente */
  }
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
 * Orden: CriptoYa USDT -> CriptoYa Binance P2P -> Binance P2P directo -> DolarAPI paralelo (respaldo).
 */
export async function fetchBinanceRate(): Promise<BinanceRateResult> {
  const usdt = await fromCriptoYaUsdt();
  if (usdt) return usdt;
  const p2p = await fromCriptoYaP2P();
  if (p2p) return p2p;
  const direct = await fromBinanceP2P();
  if (direct) return direct;
  const fallback = await fromDolarApiParalelo();
  if (fallback) return fallback;
  throw new Error('No se pudo obtener el precio de Binance.');
}
