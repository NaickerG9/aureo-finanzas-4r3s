import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  extraerDeBloque,
  fetchBcvRates,
  normalizarTasaBcv,
  parseBcvHtml,
} from '../src/lib/bcv';
import { fetchBinanceRate } from '../src/lib/binance';

const BCV_HTML = `
<html><body>
  <div id="euro"><strong> 1.015,20719760 </strong></div>
  <div id="dolar"><strong> 948,46380000 </strong></div>
</body></html>`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('BCV (lógica portada de bcv_api.html)', () => {
  it('normaliza el formato numérico venezolano', () => {
    expect(normalizarTasaBcv('948,46380000')).toBeCloseTo(948.4638, 4);
    expect(normalizarTasaBcv('1.015,2072')).toBeCloseTo(1015.2072, 4);
    expect(normalizarTasaBcv('abc')).toBeNull();
    expect(normalizarTasaBcv(null)).toBeNull();
  });

  it('extrae los bloques dolar y euro del HTML oficial', () => {
    expect(extraerDeBloque(BCV_HTML, 'dolar')).toBeCloseTo(948.4638, 4);
    expect(extraerDeBloque(BCV_HTML, 'euro')).toBeCloseTo(1015.2072, 4);
    expect(parseBcvHtml('<html></html>')).toEqual({ usd: null, eur: null });
  });

  it('usa el HTML del BCV cuando la fuente responde', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const u = String(url);
      if (u.includes('/api/bcv')) return new Response(BCV_HTML, { status: 200 });
      throw new Error('sin red');
    });
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchBcvRates();
    expect(res.source).toBe('bcv');
    expect(res.usd).toBeCloseTo(948.4638, 4);
    expect(res.eur).toBeCloseTo(1015.2072, 4);
  });

  it('cae al respaldo de DolarAPI si el BCV no responde', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const u = String(url);
      if (u.includes('ve.dolarapi.com/v1/dolares')) {
        return new Response(JSON.stringify([{ fuente: 'oficial', promedio: 950.25 }, { fuente: 'paralelo', promedio: 1090 }]), { status: 200 });
      }
      if (u.includes('ve.dolarapi.com/v1/euros')) {
        return new Response(JSON.stringify([{ fuente: 'oficial', promedio: 1020.5 }]), { status: 200 });
      }
      throw new Error('sin red');
    });
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchBcvRates();
    expect(res.source).toBe('respaldo');
    expect(res.usd).toBe(950.25);
    expect(res.eur).toBe(1020.5);
  });
});

describe('Binance P2P', () => {
  it('toma el promedio de ask/bid de CriptoYa', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ask: 1089.9, bid: 1092.5, time: 1 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchBinanceRate();
    expect(res.source).toBe('binance');
    expect(res.usd).toBeCloseTo(1091.2, 2);
  });

  it('usa el libro P2P de Binance como segundo intento', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const u = String(url);
      if (u.includes('criptoya')) throw new Error('caído');
      if (u.includes('p2p.binance.com')) {
        return new Response(
          JSON.stringify({ data: [{ adv: { price: '1086.000' } }, { adv: { price: '1087.000' } }] }),
          { status: 200 },
        );
      }
      throw new Error('sin red');
    });
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchBinanceRate();
    expect(res.source).toBe('binance');
    expect(res.usd).toBe(1086.5);
  });

  it('cae al paralelo de DolarAPI como último respaldo', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const u = String(url);
      if (u.includes('ve.dolarapi.com/v1/dolares')) {
        return new Response(JSON.stringify([{ fuente: 'oficial', promedio: 950 }, { fuente: 'paralelo', promedio: 1082.49 }]), { status: 200 });
      }
      throw new Error('sin red');
    });
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchBinanceRate();
    expect(res.source).toBe('respaldo');
    expect(res.usd).toBeCloseTo(1082.49, 2);
  });
});
