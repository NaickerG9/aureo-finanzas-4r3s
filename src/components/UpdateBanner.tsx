import { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { applyAppUpdate, checkForUpdate, dismissUpdate, isUpdateDismissed, type UpdateCheckResult } from '../lib/updates';
import { useUi } from '../store/useUi';

export function UpdateBanner() {
  const toast = useUi((s) => s.toast);
  const [state, setState] = useState<UpdateCheckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  const runCheck = useCallback(async (silent = true) => {
    try {
      const res = await checkForUpdate();
      setState(res);
      const tag = res.latest?.build || res.latest?.version || '';
      if (res.hasUpdate && tag && !isUpdateDismissed(tag)) setShow(true);
      if (!silent && !res.hasUpdate && !res.error) toast('Áureo está actualizado.', 'success');
      if (!silent && res.error) toast('No se pudo comprobar la actualización.', 'info');
      return res;
    } catch {
      if (!silent) toast('No se pudo comprobar la actualización.', 'info');
      return null;
    }
  }, [toast]);

  useEffect(() => {
    // Comprobación silenciosa al abrir + cuando vuelve la conexión/enfoque.
    void runCheck(true);
    const t = setTimeout(() => void runCheck(true), 1200);
    const onFocus = () => { void runCheck(true); };
    const onOnline = () => { void runCheck(true); };
    const onVisible = () => { if (document.visibilityState === 'visible') void runCheck(true); };
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(t);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [runCheck]);

  // Expone una comprobación manual global para Ajustes.
  useEffect(() => {
    (window as Window & { __aureoCheckUpdate?: (silent?: boolean) => Promise<UpdateCheckResult | null> }).__aureoCheckUpdate = runCheck;
    return () => {
      delete (window as Window & { __aureoCheckUpdate?: (silent?: boolean) => Promise<UpdateCheckResult | null> }).__aureoCheckUpdate;
    };
  }, [runCheck]);

  if (!show || !state?.hasUpdate || !state.latest) return null;
  const latest = state.latest;
  const tag = latest.build || latest.version;

  const dismiss = () => {
    dismissUpdate(tag);
    setShow(false);
  };

  const apply = async () => {
    setBusy(true);
    try {
      await applyAppUpdate();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="update-banner" role="status" aria-live="polite">
      <div className="update-banner__icon"><Download size={18} /></div>
      <div className="update-banner__body">
        <strong>Nueva versión disponible</strong>
        <span>
          Áureo {latest.version}{latest.build ? ` (${latest.build})` : ''}. {latest.notes || 'Toca para actualizar.'}
        </span>
      </div>
      <div className="update-banner__actions">
        <button type="button" className="btn btn--primary btn--sm" onClick={() => void apply()} disabled={busy}>
          <RefreshCw size={14} className={busy ? 'spin' : ''} /> {busy ? 'Actualizando…' : 'Actualizar'}
        </button>
        <button type="button" className="icon-btn icon-btn--sm" onClick={dismiss} aria-label="Cerrar aviso de actualización">
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
