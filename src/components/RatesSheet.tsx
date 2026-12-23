import { useEffect, useState } from 'react';
import { ArrowUpRight, RefreshCw, Save } from 'lucide-react';
import { Sheet } from './ui/Sheet';
import { Segmented } from './ui/Segmented';
import { useUi } from '../store/useUi';
import { useStore } from '../store/useStore';
import { useRates } from '../hooks/useRates';
import { formatFullDate, formatTime } from '../lib/finance';
import { num, parseAmount } from '../lib/money';

/** Número editable con coma decimal y punto de miles (es-VE), sin perder precisión. */
function editableRate(n: number): string {
  const fixed = (Math.round(n * 10000) / 10000).toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  const [int, dec] = fixed.split('.');
  const intFmt = new Intl.NumberFormat('es-VE').format(Number(int) || 0);
  return dec ? `${intFmt},${dec}` : intFmt;
}

const SOURCE_LABEL: Record<string, string> = {
  bcv: 'BCV en vivo',
  binance: 'Binance P2P en vivo',
  respaldo: 'Respaldo',
  manual: 'Manual',
};

/** Hoja de tasas: BCV (oficial) y Binance P2P, edición manual y valoración de saldos en Bs. */
export function RatesSheet() {
  const open = useUi((s) => s.fxSheetOpen);
  const setOpen = useUi((s) => s.setFxSheetOpen);
  const toast = useUi((s) => s.toast);
  const fx = useStore((s) => s.fx);
  const updateFx = useStore((s) => s.updateFx);
  const { busy, error, refresh } = useRates();

  const [bcvStr, setBcvStr] = useState('');
  const [binStr, setBinStr] = useState('');
  const [eurStr, setEurStr] = useState('');

  useEffect(() => {
    if (!open) return;
    setBcvStr(editableRate(fx.bcv.usd));
    setBinStr(editableRate(fx.binance.usd));
    setEurStr(editableRate(fx.bcv.eur));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fx.bcv.usd, fx.binance.usd, fx.bcv.eur]);

  const bcvVal = parseAmount(bcvStr);
  const binVal = parseAmount(binStr);
  const eurVal = parseAmount(eurStr);
  const gap = bcvVal > 0 && binVal > 0 ? ((binVal - bcvVal) / bcvVal) * 100 : 0;
  const updated = new Date(fx.updatedAt);

  const saveManual = () => {
    if (!(bcvVal > 0) || !(binVal > 0)) {
      toast('Escribe tasas mayores que cero.', 'error');
      return;
    }
    const nowIso = new Date().toISOString();
    const eur = eurVal > 0 ? eurVal : fx.bcv.eur * (bcvVal / (fx.bcv.usd || 1));
    updateFx({
      bcv: { usd: bcvVal, eur, source: 'manual', updatedAt: nowIso },
      eurUsd: eur / bcvVal,
      binance: { usd: binVal, source: 'manual', updatedAt: nowIso },
      updatedAt: nowIso,
    });
    toast('Tasas guardadas en modo manual.', 'success');
    setOpen(false);
  };

  const handleRefresh = async () => {
    await refresh();
    const st = useStore.getState().fx;
    const live = st.bcv.source === 'bcv' || st.binance.source === 'binance';
    toast(
      live ? 'Tasas actualizadas desde internet.' : 'No se pudo conectar: se mantienen las últimas tasas guardadas.',
      live ? 'success' : 'info',
    );
  };

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="Tasas de cambio"
      subtitle={updated && !Number.isNaN(updated.getTime()) ? `Actualizadas el ${formatFullDate(updated)} · ${formatTime(updated)}` : 'Sin fecha de actualización'}
      footer={
        <button type="button" className="btn btn--primary btn--full btn--lg" onClick={saveManual}>
          <Save size={17} /> Guardar tasas manuales
        </button>
      }
    >
      <div className="rates-sheet">
        <div className="rates-sheet__cards">
          <label className="rate-edit">
            <span className="rate-edit__head">
              <span className="rate-edit__name"><i className="rate-pill__icon rate-pill__icon--bcv"><ArrowUpRight size={13} /></i> BCV oficial</span>
              <span className={`source-tag source-tag--${fx.bcv.source}`}>{SOURCE_LABEL[fx.bcv.source] ?? fx.bcv.source}</span>
            </span>
            <span className="rate-edit__field">
              <span>Bs</span>
              <input inputMode="decimal" value={bcvStr} onChange={(e) => setBcvStr(e.target.value)} aria-label="Tasa BCV bolívares por dólar" />
              <small>/ USD</small>
            </span>
            <span className="rate-edit__hint">También se usa para valorar tus cuentas en bolívares.</span>
          </label>

          <label className="rate-edit">
            <span className="rate-edit__head">
              <span className="rate-edit__name"><i className="rate-pill__icon rate-pill__icon--binance"><ArrowUpRight size={13} /></i> Binance P2P</span>
              <span className={`source-tag source-tag--${fx.binance.source}`}>{SOURCE_LABEL[fx.binance.source] ?? fx.binance.source}</span>
            </span>
            <span className="rate-edit__field">
              <span>Bs</span>
              <input inputMode="decimal" value={binStr} onChange={(e) => setBinStr(e.target.value)} aria-label="Precio de Binance P2P en bolívares por USDT" />
              <small>/ USDT</small>
            </span>
            <span className="rate-edit__hint">Promedio P2P USDT/VES. Es la referencia de “Bs Binance”.</span>
          </label>
        </div>

        <div className="rates-sheet__gap">
          <div>
            <span className="rates-sheet__gap-label">Equivalencia Binance → BCV</span>
            <strong className={gap >= 0 ? 'is-up' : 'is-down'}>{bcvVal > 0 ? `$ ${num(binVal / bcvVal, 2)}` : '—'}</strong>
          </div>
          <p>
            1 USDT en Binance (<strong>Bs {num(binVal, 2)}</strong>) equivale a <strong>{bcvVal > 0 ? num(binVal / bcvVal, 2) : '—'} USD</strong> al precio BCV (Bs {num(bcvVal, 2)}). Brecha: {num(gap, 1)} %.
          </p>
        </div>

        <label className="field">
          <span className="field__label">Euro oficial BCV <em>(Bs por EUR)</em></span>
          <input className="field__input" inputMode="decimal" value={eurStr} onChange={(e) => setEurStr(e.target.value)} />
          <span className="field__hint">Se usa si registras cuentas en euros.</span>
        </label>

        <div className="field">
          <span className="field__label">¿Con qué tasa se valoran las cuentas en bolívares?</span>
          <Segmented
            options={[
              { id: 'bcv', label: 'BCV (oficial)' },
              { id: 'binance', label: 'Binance P2P' },
            ]}
            value={fx.valuation}
            onChange={(v) => updateFx({ valuation: v as 'bcv' | 'binance' })}
            ariaLabel="Valoración de saldos en bolívares"
            className="segmented--full"
          />
          <span className="field__hint">
            Afecta cómo se convierte a USD el saldo de cuentas en Bs dentro de tu patrimonio. Cambia la vista de montos arriba del inicio para ver todo en USD, Bs BCV o Bs Binance.
          </span>
        </div>

        <div className="rates-sheet__actions">
          <button type="button" className="btn btn--soft btn--full" onClick={handleRefresh} disabled={busy}>
            <RefreshCw size={16} className={busy ? 'spin' : ''} /> {busy ? 'Consultando BCV y Binance…' : 'Actualizar desde internet'}
          </button>
          {error && <p className="rates-sheet__error">{error}</p>}
        </div>
      </div>
    </Sheet>
  );
}
