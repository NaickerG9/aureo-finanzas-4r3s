import { useCallback, useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { fetchBcvRates } from '../lib/bcv';
import { fetchBinanceRate } from '../lib/binance';

export interface RatesState {
  busy: boolean;
  error: string | null;
  refresh: (opts?: { silent?: boolean }) => Promise<void>;
}

let inflight: Promise<void> | null = null;

/**
 * Actualiza las tasas del BCV (misma lógica de `bcv_api.html`) y de Binance P2P.
 * Las peticiones concurrentes se comparten para no duplicar llamadas.
 */
export function useRates(): RatesState {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const refresh = useCallback(async (opts?: { silent?: boolean }) => {
    if (inflight) {
      setBusy(true);
      try {
        await inflight;
      } finally {
        setBusy(false);
      }
      return;
    }
    running.current = true;
    setBusy(true);
    if (!opts?.silent) setError(null);

    inflight = (async () => {
      const [bcvRes, binRes] = await Promise.allSettled([fetchBcvRates(), fetchBinanceRate()]);
      const nowIso = new Date().toISOString();
      const store = useStore.getState();
      const bcv = bcvRes.status === 'fulfilled' ? bcvRes.value : null;
      const bin = binRes.status === 'fulfilled' ? binRes.value : null;
      if (bcv || bin) {
        store.updateFx({
          updatedAt: nowIso,
          ...(bcv && bcv.usd
            ? {
                bcv: {
                  usd: bcv.usd,
                  ...(bcv.eur ? { eur: bcv.eur } : {}),
                  source: bcv.source === 'bcv' ? ('bcv' as const) : ('respaldo' as const),
                  updatedAt: nowIso,
                },
              }
            : {}),
          ...(bin
            ? {
                binance: {
                  usd: bin.usd,
                  source: bin.source === 'binance' ? ('binance' as const) : ('respaldo' as const),
                  updatedAt: nowIso,
                },
              }
            : {}),
        });
      }
      if (bcvRes.status === 'rejected' && binRes.status === 'rejected') {
        setError('Sin conexión para actualizar tasas. Se mantienen las últimas guardadas.');
      } else if (bcvRes.status === 'rejected') {
        setError('No se pudo consultar el BCV; se mantiene la última tasa oficial.');
      } else if (binRes.status === 'rejected') {
        setError('No se pudo consultar Binance; se mantiene la última tasa P2P.');
      } else {
        setError(null);
      }
    })();

    try {
      await inflight;
    } finally {
      inflight = null;
      running.current = false;
      setBusy(false);
    }
  }, []);

  return { busy, error, refresh };
}

/** ¿Las tasas guardadas están viejas o son de respaldo? */
export function ratesNeedRefresh(fx: {
  updatedAt: string;
  bcv: { source: string };
  binance: { source: string };
}, maxAgeMin = 30): boolean {
  const age = Date.now() - new Date(fx.updatedAt).getTime();
  return !Number.isFinite(age) || age > maxAgeMin * 60_000 || fx.bcv.source === 'respaldo' || fx.binance.source === 'respaldo';
}
