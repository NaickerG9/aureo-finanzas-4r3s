import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import {
  Bot,
  Check,
  CloudDownload,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  Info,
  Landmark,
  Moon,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  SunMoon,
  TriangleAlert,
  Upload,
  UserRound,
  Wallet,
} from 'lucide-react';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/ui/Sheet';
import { Segmented } from '../components/ui/Segmented';
import { Avatar } from '../components/ui/Avatar';
import { AiSettingsPanel } from '../components/AiSettingsPanel';
import { BrandMark } from '../components/illustrations/Illustrations';
import { useStore, dataSlice } from '../store/useStore';
import { useUi } from '../store/useUi';
import { useRates } from '../hooks/useRates';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { exportBackup, importBackup, txnsToCsv } from '../lib/backup';
import { saveTextFile } from '../lib/files';
import { activeSources, formatFullDate, formatTime, totalUsd } from '../lib/finance';
import { DISPLAY_OPTIONS, fmtUsd, num } from '../lib/money';
import { VALUATION_LABEL } from '../lib/defaults';
import { cx } from '../lib/utils';
import { APP_VERSION, BUILD_ID, REMOTE_VERSION_URL, checkForUpdate } from '../lib/updates';
import type { AppData, DisplayRate, ThemePref } from '../lib/types';

const THEME_OPTIONS: { id: ThemePref; label: string; icon: ReactNode }[] = [
  { id: 'light', label: 'Claro', icon: <Sun size={14} /> },
  { id: 'dark', label: 'Oscuro', icon: <Moon size={14} /> },
  { id: 'auto', label: 'Auto', icon: <SunMoon size={14} /> },
];

const SOURCE_LABEL: Record<string, string> = {
  bcv: 'BCV en vivo',
  binance: 'Binance P2P en vivo',
  respaldo: 'Respaldo',
  manual: 'Manual',
};

type ConfirmKind = 'demo' | 'blank' | 'reset';

interface PendingRestore {
  fileName: string;
  data: AppData;
  warnings: string[];
}

function Block({
  icon,
  title,
  subtitle,
  children,
  tone,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  children: ReactNode;
  tone?: 'gold' | 'green' | 'blue' | 'violet' | 'coral';
}) {
  return (
    <section className="card settings-block">
      <header className="settings-block__head">
        <span className={cx('settings-block__icon', tone && `settings-block__icon--${tone}`)}>{icon}</span>
        <div>
          <h2 className="settings-block__title">{title}</h2>
          {subtitle && <p className="settings-block__sub">{subtitle}</p>}
        </div>
      </header>
      <div className="settings-block__body">{children}</div>
    </section>
  );
}

export function Ajustes() {
  const profiles = useStore((s) => s.profiles);
  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const txns = useStore((s) => s.txns);
  const budgets = useStore((s) => s.budgets);
  const fx = useStore((s) => s.fx);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const updateFx = useStore((s) => s.updateFx);
  const resetAll = useStore((s) => s.resetAll);
  const loadDemo = useStore((s) => s.loadDemo);
  const startBlank = useStore((s) => s.startBlank);
  const replaceData = useStore((s) => s.replaceData);
  const setFxSheetOpen = useUi((s) => s.setFxSheetOpen);
  const toast = useUi((s) => s.toast);

  const { busy: ratesBusy, error: ratesError, refresh: refreshRates } = useRates();
  const { canInstall, installed, standalone, promptInstall } = useInstallPrompt();

  const restoreInputRef = useRef<HTMLInputElement>(null);
  const [nameStr, setNameStr] = useState(settings.userName);
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null);
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null);

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateMsg(null);
    try {
      const res = await checkForUpdate();
      if (res.hasUpdate && res.latest) {
        const tag = res.latest.version + (res.latest.build ? ` (${res.latest.build})` : '');
        setUpdateMsg(`Hay una nueva versión: ${tag}.`);
        toast(`Actualización disponible: ${tag}`, 'info');
      } else if (res.error) {
        setUpdateMsg(`No se pudo comprobar: ${res.error}`);
        toast('No se pudo comprobar la actualización.', 'info');
      } else {
        setUpdateMsg('Ya tienes la última versión disponible.');
        toast('Áureo está actualizado.', 'success');
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  useEffect(() => {
    setNameStr(settings.userName);
  }, [settings.userName]);

  const display = settings.baseDisplay;
  const liveSources = useMemo(() => activeSources({ accounts, cards }), [accounts, cards]);
  const updated = new Date(fx.updatedAt);
  const updatedLabel = Number.isNaN(updated.getTime()) ? 'sin fecha' : `${formatFullDate(updated)} · ${formatTime(updated)}`;
  const bcvUpdated = new Date(fx.bcv.updatedAt);
  const binUpdated = new Date(fx.binance.updatedAt);
  const nameDirty = nameStr.trim() !== settings.userName && (nameStr.trim().length > 0 || settings.userName.length > 0);

  const saveName = (e: FormEvent) => {
    e.preventDefault();
    const next = nameStr.trim() || 'Luis';
    setSettings({ userName: next });
    setNameStr(next);
    toast('Nombre actualizado.', 'success');
  };

  const handleRefreshRates = async () => {
    await refreshRates();
    const st = useStore.getState().fx;
    toast(
      st.bcv.source === 'bcv' || st.binance.source === 'binance' ? 'Tasas actualizadas desde internet.' : 'No se pudo conectar: se mantienen las últimas tasas guardadas.',
      st.bcv.source === 'bcv' || st.binance.source === 'binance' ? 'success' : 'info',
    );
  };

  const stamp = new Date().toISOString().slice(0, 10);

  const handleExportBackup = async () => {
    try {
      const raw = exportBackup(dataSlice(useStore.getState()));
      const mode = await saveTextFile(`aureo-respaldo-${stamp}.json`, raw, 'application/json');
      toast(mode === 'shared' ? 'Respaldo listo para compartir.' : 'Respaldo JSON descargado.', 'success');
    } catch {
      toast('No se pudo exportar el respaldo. Intenta de nuevo.', 'error');
    }
  };

  const handleExportCsv = async () => {
    try {
      const raw = txnsToCsv(dataSlice(useStore.getState()));
      const mode = await saveTextFile(`aureo-movimientos-${stamp}.csv`, raw, 'text/csv');
      toast(mode === 'shared' ? 'CSV listo para compartir.' : 'Historial CSV descargado.', 'success');
    } catch {
      toast('No se pudo exportar el CSV. Intenta de nuevo.', 'error');
    }
  };

  const handleRestoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = importBackup(text);
      setPendingRestore({ fileName: file.name, data: res.data, warnings: res.warnings });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'No se pudo leer el respaldo.', 'error');
    }
  };

  const confirmRestore = () => {
    if (!pendingRestore) return;
    replaceData({
      ...pendingRestore.data,
      settings: {
        ...pendingRestore.data.settings,
        theme: settings.theme,
        baseDisplay: display,
        onboarded: true,
      },
    });
    setPendingRestore(null);
    toast('Respaldo restaurado. Tus perfiles, cuentas y movimientos están de vuelta.', 'success');
  };

  const confirmCopy: Record<ConfirmKind, { title: string; text: string; cta: string; tone: 'primary' | 'danger' }> = {
    demo: {
      title: 'Cargar datos de ejemplo',
      text: 'Se reemplazarán tus perfiles, cuentas, tarjetas, movimientos y presupuestos actuales por los datos de demostración (3 perfiles, 8 cuentas, 4 tarjetas y 125 días de historial). Tu tema y tu vista se conservan. Exporta un respaldo antes si quieres guardar lo que tienes.',
      cta: 'Sí, cargar datos demo',
      tone: 'primary',
    },
    blank: {
      title: 'Empezar en blanco',
      text: 'Se reemplazará todo por un espacio vacío con tu perfil principal, sin cuentas ni movimientos. Útil si ya vas a registrar tus finanzas reales. Esta acción no se puede deshacer.',
      cta: 'Sí, empezar en blanco',
      tone: 'primary',
    },
    reset: {
      title: 'Restablecer Áureo',
      text: 'Se borrarán todos tus perfiles, cuentas, tarjetas, movimientos, presupuestos, reglas de comisión, datos del POS, tasas manuales y la conversación del asistente. Volverás a la pantalla de bienvenida. Esta acción no se puede deshacer.',
      cta: 'Sí, borrar todo',
      tone: 'danger',
    },
  };

  const handleConfirmAction = () => {
    if (!confirm) return;
    if (confirm === 'demo') {
      loadDemo(settings.userName || 'Luis');
      toast('Datos de ejemplo cargados. Explora Áureo con calma.', 'success');
    } else if (confirm === 'blank') {
      startBlank(settings.userName || 'Luis');
      toast('Espacio en blanco listo. Agrega tus cuentas y tarjetas para empezar.', 'success');
    } else {
      resetAll();
      toast('Áureo se restableció por completo.', 'info');
    }
    setConfirm(null);
  };

  const handleInstall = async () => {
    const ok = await promptInstall();
    toast(
      ok ? 'Áureo instalada. Ábrela desde tu pantalla de inicio.' : 'Instalación cancelada. Puedes intentarlo de nuevo cuando quieras.',
      ok ? 'success' : 'info',
    );
  };

  const me = profiles[0];

  return (
    <div className="screen ajustes-screen">
      <ScreenHeader
        eyebrow="A tu manera"
        title="Ajustes"
        subtitle="Moneda de vista, tasas BCV y Binance, tema, asistente IA, respaldos y más. Todo se guarda en tu dispositivo."
      />

      {/* Perfil y apariencia */}
      <Block icon={<UserRound size={19} />} title="Perfil y apariencia" subtitle="Cómo te saluda Áureo y cómo se ve la app." tone="gold">
        <form className="name-form" onSubmit={saveName}>
          <label className="field">
            <span className="field__label">Tu nombre</span>
            <div className="name-form__row">
              <input
                className="field__input"
                value={nameStr}
                onChange={(e) => setNameStr(e.target.value)}
                placeholder="Luis"
                maxLength={24}
                autoComplete="given-name"
              />
              <button type="submit" className="btn btn--primary btn--sm" disabled={!nameDirty}>
                <Save size={15} /> Guardar
              </button>
            </div>
            <span className="field__hint">
              <span>
                Se usa en el saludo de Inicio. Los perfiles (personas y negocios) se editan en{' '}
                <a href="#/cuentas" className="inline-link">Cuentas y perfiles</a>.
              </span>
            </span>
          </label>
        </form>

        <div className="field">
          <span className="field__label">Vista de los montos</span>
          <Segmented
            options={DISPLAY_OPTIONS.map((o) => ({ id: o.id, label: o.label }))}
            value={display}
            onChange={(v) => setSettings({ baseDisplay: v as DisplayRate })}
            ariaLabel="Moneda de visualización"
            className="segmented--full"
          />
          <span className="field__hint">
            La contabilidad interna siempre es en USD. Cambia la vista cuando quieras; el interruptor también está arriba del inicio.
          </span>
        </div>

        <div className="field">
          <span className="field__label">Tema</span>
          <Segmented
            options={THEME_OPTIONS}
            value={settings.theme}
            onChange={(v) => {
              setSettings({ theme: v });
              toast(v === 'auto' ? 'Tema automático: sigue al sistema.' : `Tema ${v === 'light' ? 'claro' : 'oscuro'} activado.`, 'info');
            }}
            ariaLabel="Tema de la app"
            className="segmented--full"
          />
          <span className="field__hint">Claro: crema y oro. Oscuro: obsidiana y oro. Auto: según tu sistema.</span>
        </div>
      </Block>

      {/* Tasas */}
      <Block icon={<RefreshCw size={19} />} title="Tasas BCV y Binance" subtitle="Dólar oficial, dólar P2P y valoración de tus cuentas en bolívares." tone="green">
        <div className="rate-manage">
          <div className="rate-manage__card">
            <div className="rate-manage__head">
              <span className="rate-manage__name">BCV · Oficial</span>
              <span className={`source-tag source-tag--${fx.bcv.source}`}>{SOURCE_LABEL[fx.bcv.source] ?? fx.bcv.source}</span>
            </div>
            <p className="rate-manage__value">Bs {num(fx.bcv.usd, 2)}</p>
            <span className="rate-manage__unit">por 1 USD · Euro Bs {num(fx.bcv.eur, 2)}</span>
            <span className="rate-manage__when">
              {Number.isNaN(bcvUpdated.getTime()) ? 'Sin actualizar' : `Actualizada ${formatTime(bcvUpdated)}`}
            </span>
          </div>
          <div className="rate-manage__card rate-manage__card--dark">
            <div className="rate-manage__head">
              <span className="rate-manage__name">Binance · P2P</span>
              <span className={`source-tag source-tag--${fx.binance.source}`}>{SOURCE_LABEL[fx.binance.source] ?? fx.binance.source}</span>
            </div>
            <p className="rate-manage__value">Bs {num(fx.binance.usd, 2)}</p>
            <span className="rate-manage__unit">por 1 USDT</span>
            <span className="rate-manage__when">
              {Number.isNaN(binUpdated.getTime()) ? 'Sin actualizar' : `Actualizada ${formatTime(binUpdated)}`}
            </span>
          </div>
        </div>

        <p className="rate-manage__stamp">
          <Info size={13} /> Última actualización general: {updatedLabel}
        </p>

        <div className="field">
          <span className="field__label">¿Con qué tasa se valoran las cuentas en bolívares?</span>
          <Segmented
            options={[
              { id: 'bcv', label: 'BCV (oficial)' },
              { id: 'binance', label: 'Binance P2P' },
            ]}
            value={fx.valuation}
            onChange={(v) => {
              updateFx({ valuation: v as 'bcv' | 'binance' });
              toast(`Saldos en bolívares valorados a ${VALUATION_LABEL[v as 'bcv' | 'binance']}.`, 'info');
            }}
            ariaLabel="Valoración de saldos en bolívares"
            className="segmented--full"
          />
          <span className="field__hint">
            Afecta cómo se convierte a USD el saldo de cuentas en Bs dentro de tu patrimonio y cómo se calculan transferencias entre monedas. La vista «Bs BCV» y «Bs Binance» siempre usan su propia tasa.
          </span>
        </div>

        <div className="settings-actions-row">
          <button type="button" className="btn btn--soft btn--grow" onClick={handleRefreshRates} disabled={ratesBusy}>
            <RefreshCw size={16} className={ratesBusy ? 'spin' : ''} /> {ratesBusy ? 'Consultando…' : 'Actualizar tasas'}
          </button>
          <button type="button" className="btn btn--soft btn--grow" onClick={() => setFxSheetOpen(true)}>
            <Landmark size={16} /> Editar tasas
          </button>
        </div>
        {ratesError && (
          <p className="field__hint field__hint--warn" role="status">
            <TriangleAlert size={13} /> {ratesError}
          </p>
        )}
        <p className="field__hint">
          Áureo consulta la tasa oficial en la web del BCV (misma lógica que el sistema original de 4R3S), el precio P2P de Binance y un respaldo en DolarAPI. Si no hay internet, usa la última tasa guardada o puedes fijarla manualmente.
        </p>
      </Block>

      {/* Asistente IA */}
      <Block icon={<Bot size={19} />} title="Asistente IA" subtitle="Elige entre el motor local (0 tokens) o conecta tu propia IA." tone="violet">
        <AiSettingsPanel />
      </Block>

      {/* Datos y respaldo */}
      <Block icon={<Database size={19} />} title="Datos y respaldo" subtitle="Exporta, restaura o reinicia tu información. Nada sale de tu dispositivo salvo que tú lo exportes." tone="blue">
        <div className="data-snapshot">
          <div>
            <strong>{profiles.length}</strong>
            <span>{profiles.length === 1 ? 'perfil' : 'perfiles'}</span>
          </div>
          <div>
            <strong>{liveSources.length}</strong>
            <span>{liveSources.length === 1 ? 'fuente activa' : 'fuentes activas'}</span>
          </div>
          <div>
            <strong>{txns.length}</strong>
            <span>{txns.length === 1 ? 'movimiento' : 'movimientos'}</span>
          </div>
          <div>
            <strong>{budgets.length}</strong>
            <span>{budgets.length === 1 ? 'presupuesto' : 'presupuestos'}</span>
          </div>
        </div>

        <div className="backup-grid">
          <button type="button" className="backup-tile" onClick={handleExportBackup}>
            <span className="backup-tile__icon backup-tile__icon--gold"><Download size={18} /></span>
            <span className="backup-tile__text">
              <strong>Exportar respaldo</strong>
              <small>JSON completo (sin API key ni chat)</small>
            </span>
            <ChevronRightSmall />
          </button>
          <button type="button" className="backup-tile" onClick={handleExportCsv}>
            <span className="backup-tile__icon backup-tile__icon--green"><FileSpreadsheet size={18} /></span>
            <span className="backup-tile__text">
              <strong>Exportar movimientos</strong>
              <small>CSV para Excel o Google Sheets</small>
            </span>
            <ChevronRightSmall />
          </button>
          <button type="button" className="backup-tile" onClick={() => restoreInputRef.current?.click()}>
            <span className="backup-tile__icon backup-tile__icon--blue"><Upload size={18} /></span>
            <span className="backup-tile__text">
              <strong>Importar respaldo</strong>
              <small>Restaura un archivo JSON de Áureo</small>
            </span>
            <ChevronRightSmall />
          </button>
        </div>
        <input
          ref={restoreInputRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          onChange={handleRestoreFile}
          aria-label="Elegir respaldo JSON de Áureo"
          tabIndex={-1}
        />

        <div className="danger-zone">
          <p className="danger-zone__title">Empezar de nuevo</p>
          <div className="system-row">
            <span className="system-row__icon system-row__icon--gold"><Sparkles size={17} /></span>
            <div className="system-row__text">
              <strong>Cargar datos de ejemplo</strong>
              <small>3 perfiles, 8 cuentas, 4 tarjetas y 125 días de historial para probar todo.</small>
            </div>
            <button type="button" className="btn btn--soft btn--sm" onClick={() => setConfirm('demo')}>Cargar demo</button>
          </div>
          <div className="system-row">
            <span className="system-row__icon system-row__icon--green"><Wallet size={17} /></span>
            <div className="system-row__text">
              <strong>Empezar en blanco</strong>
              <small>Solo tu perfil principal, sin cuentas ni movimientos.</small>
            </div>
            <button type="button" className="btn btn--soft btn--sm" onClick={() => setConfirm('blank')}>En blanco</button>
          </div>
          <div className="system-row system-row--danger">
            <span className="system-row__icon system-row__icon--coral"><RotateCcw size={17} /></span>
            <div className="system-row__text">
              <strong>Restablecer todo</strong>
              <small>Borra tus datos y vuelve a la bienvenida.</small>
            </div>
            <button type="button" className="btn btn--ghost btn--danger-text btn--sm" onClick={() => setConfirm('reset')}>Borrar todo</button>
          </div>
        </div>
      </Block>

      {/* Instalar app */}
      <Block icon={<Smartphone size={19} />} title="App instalable" subtitle="Úsala como app nativa desde tu inicio, incluso sin conexión." tone="coral">
        <div className="install-card">
          <span className="install-card__icon">{standalone || installed ? <Check size={20} /> : <CloudDownload size={20} />}</span>
          <div className="install-card__text">
            <strong>{standalone || installed ? 'Áureo está instalada en este dispositivo' : 'Instala Áureo en tu dispositivo'}</strong>
            <p>
              {standalone || installed
                ? 'Se abre a pantalla completa, con su icono dorado, y funciona sin conexión. Tus datos siguen guardados localmente.'
                : canInstall
                  ? 'Pulsa el botón para agregarla a tu pantalla de inicio. Se abrirá como app y funcionará sin conexión.'
                  : 'En Chrome o Edge (Android o PC) elige «Instalar app» en el menú del navegador o en la barra de direcciones. En iPhone o iPad: Compartir → «Agregar a pantalla de inicio».'}
            </p>
          </div>
        </div>
        {canInstall && !standalone && (
          <button type="button" className="btn btn--primary btn--full" onClick={handleInstall}>
            <CloudDownload size={17} /> Instalar Áureo
          </button>
        )}
        <ul className="install-perks">
          <li><ShieldCheck size={14} /> Funciona sin internet: tus datos viven en este dispositivo.</li>
          <li><Sparkles size={14} /> Icono propio, pantalla completa y arranque instantáneo.</li>
          <li><Smartphone size={14} /> ¿Android? También puedes compilar la app nativa (ver README).</li>
        </ul>
      </Block>

      {/* Actualizaciones */}
      <Block icon={<RefreshCw size={19} />} title="Actualizaciones" subtitle="Áureo puede buscar nuevas versiones publicadas en GitHub." tone="green">
        <div className="system-row">
          <span className="system-row__icon system-row__icon--green"><CloudDownload size={17} /></span>
          <div className="system-row__text">
            <strong>Versión instalada</strong>
            <small>v{APP_VERSION} · build {BUILD_ID}</small>
          </div>
          <button type="button" className="btn btn--soft btn--sm" onClick={handleCheckUpdate} disabled={checkingUpdate}>
            {checkingUpdate ? <RefreshCw size={14} className="spin" /> : <RefreshCw size={14} />}
            {checkingUpdate ? 'Buscando…' : 'Buscar'}
          </button>
        </div>
        {updateMsg && <p className="field__hint" style={{marginTop:8}}>{updateMsg}</p>}
        <p className="field__hint" style={{marginTop:8}}>
          <span>Al publicar una actualización en GitHub, la app lo detecta y te ofrece aplicarla. Fuente: <span className="inline-link" style={{wordBreak:'break-all'}}>{REMOTE_VERSION_URL}</span></span>
        </p>
      </Block>

      {/* Acerca de */}
      <Block icon={<Sparkles size={19} />} title="Acerca de Áureo" subtitle="Hecho con cariño para Venezuela por 4R3S.">
        <div className="about">
          <div className="about__brand">
            <BrandMark size={52} />
            <div>
              <p className="about__name">Áureo</p>
              <p className="about__tag">Tu dinero, con claridad dorada.</p>
              <p className="about__ver">Versión {APP_VERSION} · build {BUILD_ID} · by 4R3S</p>
            </div>
          </div>
          <ul className="about__list">
            <li><Check size={14} /> Contabilidad siempre en USD con vista en USD, Bs BCV y Bs Binance.</li>
            <li><Check size={14} /> Perfiles separados, cuentas, tarjetas, presupuestos y comisiones.</li>
            <li><Check size={14} /> Asistente en español con motor local (0 tokens) o IA conectada.</li>
            <li><Check size={14} /> Puente con 4R3S Inventory / Ares Inventory Desktop.</li>
            <li><Check size={14} /> Respaldo JSON, exportación CSV y funcionamiento offline.</li>
          </ul>
          <div className="about__disclaimer">
            <Info size={15} />
            <p>
              Áureo es una herramienta de registro y análisis personal. No es un banco ni una app de pagos: no mueve dinero real ni se conecta a entidades financieras. Las tasas del BCV y de Binance P2P son referenciales y pueden variar; puedes editarlas manualmente.
            </p>
          </div>
          {me && (
            <div className="about__maker">
              <Avatar profile={me} size={26} />
              <span>Hecha para {me.name} · 4R3S Inventory</span>
            </div>
          )}
        </div>
      </Block>

      <p className="screen-footnote">
        <Sparkles size={12} /> Áureo 1.0.0 · PWA + Android · datos locales en este dispositivo
      </p>

      {/* Confirmar acciones destructivas / de reemplazo */}
      <Sheet
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={confirm ? confirmCopy[confirm].title : ''}
        subtitle="Confirma antes de continuar"
        footer={
          confirm && (
            <div className="sheet-actions">
              <button type="button" className="btn btn--ghost" onClick={() => setConfirm(null)}>Cancelar</button>
              <button
                type="button"
                className={cx('btn btn--grow', confirmCopy[confirm].tone === 'danger' ? 'btn--danger' : 'btn--primary')}
                onClick={handleConfirmAction}
              >
                {confirmCopy[confirm].cta}
              </button>
            </div>
          )
        }
      >
        {confirm && (
          <div className="confirm-sheet">
            <p className="confirm-sheet__text">
              {confirm === 'reset' && <TriangleAlert size={17} />}
              {confirmCopy[confirm].text}
            </p>
            {txns.length > 0 && confirm !== 'reset' && (
              <p className="field__hint">
                Ahora mismo tienes {txns.length} {txns.length === 1 ? 'movimiento registrado' : 'movimientos registrados'} en {liveSources.length} {liveSources.length === 1 ? 'fuente activa' : 'fuentes activas'}, con un patrimonio de {fmtUsd(totalUsd(dataSlice(useStore.getState())), 'USD', fx)}.
              </p>
            )}
          </div>
        )}
      </Sheet>

      {/* Confirmar restauración de respaldo */}
      <Sheet
        open={Boolean(pendingRestore)}
        onClose={() => setPendingRestore(null)}
        title="Restaurar respaldo"
        subtitle={pendingRestore?.fileName}
        footer={
          <div className="sheet-actions">
            <button type="button" className="btn btn--ghost" onClick={() => setPendingRestore(null)}>Cancelar</button>
            <button type="button" className="btn btn--primary btn--grow" onClick={confirmRestore}>
              <FileJson size={16} /> Restaurar respaldo
            </button>
          </div>
        }
      >
        {pendingRestore && (
          <div className="restore-sheet">
            <p className="restore-sheet__lead">
              Este respaldo reemplazará tus datos actuales. Esto es lo que contiene:
            </p>
            <div className="preview__stats">
              <div>
                <span>Perfiles</span>
                <strong>{pendingRestore.data.profiles.length}</strong>
              </div>
              <div>
                <span>Cuentas y tarjetas</span>
                <strong>{pendingRestore.data.accounts.length + pendingRestore.data.cards.length}</strong>
              </div>
              <div>
                <span>Movimientos</span>
                <strong>{pendingRestore.data.txns.length}</strong>
              </div>
            </div>
            {pendingRestore.data.txns.length > 0 && (
              <p className="field__hint">
                Patrimonio en el respaldo:{' '}
                <strong>
                  {fmtUsd(
                    totalUsd({
                      accounts: pendingRestore.data.accounts,
                      cards: pendingRestore.data.cards,
                      txns: pendingRestore.data.txns,
                      fx: pendingRestore.data.fx,
                    }),
                    'USD',
                    fx,
                  )}
                </strong>{' '}
                (valorado en USD con las tasas guardadas en el respaldo).
              </p>
            )}
            {pendingRestore.warnings.length > 0 && (
              <ul className="restore-sheet__warnings">
                {pendingRestore.warnings.map((w) => (
                  <li key={w}><TriangleAlert size={14} /> {w}</li>
                ))}
              </ul>
            )}
            <p className="field__hint">
              Tu tema y tu vista actuales se conservan. La API key del asistente no viene en los respaldos por seguridad.
            </p>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function ChevronRightSmall() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

