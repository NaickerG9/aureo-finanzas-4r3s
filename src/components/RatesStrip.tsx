import { RefreshCw, TrendingUp } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useRates } from '../hooks/useRates';
import { formatTime } from '../lib/finance';
import { num } from '../lib/money';

/**
 * Franja de tasas del dashboard: BCV (oficial) y Binance P2P, con actualización.
 * Toca cualquier tasa para ver/editar el detalle.
 */
export function RatesStrip({ onOpen }: { onOpen?: () => void }) {
  const fx = useStore((s) => s.fx);
  const { busy, error, refresh } = useRates();

  const when = (() => {
    const d = new Date(fx.updatedAt);
    if (Number.isNaN(d.getTime())) return '';
    return formatTime(d);
  })();

  return (
    <div className="rates-strip-wrap">
      <div className="rates-strip" role="group" aria-label="Tasas de cambio">
        <button type="button" className="rate-pill" onClick={onOpen}>
          <span className="rate-pill__icon rate-pill__icon--bcv" aria-hidden="true">
            <TrendingUp size={15} />
          </span>
          <span className="rate-pill__body">
            <span className="rate-pill__label">
              BCV <i className={`rate-dot rate-dot--${fx.bcv.source}`} title={fx.bcv.source === 'bcv' ? 'Dato oficial en vivo' : fx.bcv.source === 'manual' ? 'Tasa manual' : 'Respaldo'} />
            </span>
            <span className="rate-pill__value">
              <strong>Bs {num(fx.bcv.usd, 2)}</strong>
              <small>/ $</small>
            </span>
          </span>
        </button>

        <button type="button" className="rate-pill" onClick={onOpen}>
          <span className="rate-pill__icon rate-pill__icon--binance" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
              <path d="M12 2.6 15.3 5.9 12 9.2 8.7 5.9 12 2.6Zm-5.7 5 2.1 2.1L6.3 11.8 4.2 9.7l2.1-2.1Zm11.4 0 2.1 2.1-2.1 2.1-2.1-2.1 2.1-2.1ZM12 9.4l2.8 2.7L12 14.8l-2.8-2.7L12 9.4Zm-5.7 4.4 2.1 2.1-2.1 2.1-2.1-2.1 2.1-2.1Zm11.4 0 2.1 2.1-2.1 2.1-2.1-2.1 2.1-2.1ZM12 14.9l3.3 3.3L12 21.5l-3.3-3.3 3.3-3.3Z" />
            </svg>
          </span>
          <span className="rate-pill__body">
            <span className="rate-pill__label">
              Binance <i className={`rate-dot rate-dot--${fx.binance.source}`} title={fx.binance.source === 'binance' ? 'P2P en vivo' : fx.binance.source === 'manual' ? 'Tasa manual' : 'Respaldo'} />
            </span>
            <span className="rate-pill__value">
              <strong>Bs {num(fx.binance.usd, 2)}</strong>
              <small>/ USDT</small>
            </span>
          </span>
        </button>

        <button
          type="button"
          className={`rate-refresh ${busy ? 'is-busy' : ''}`}
          onClick={() => refresh()}
          disabled={busy}
          aria-label="Actualizar tasas"
          title={when ? `Actualizado ${when}` : 'Actualizar tasas'}
        >
          <RefreshCw size={17} />
        </button>
      </div>
      {error && <p className="rates-strip__error">{error}</p>}
    </div>
  );
}
