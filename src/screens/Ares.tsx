import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Clock,
  CloudUpload,
  ClipboardPaste,
  FileCode2,
  FileJson,
  HelpCircle,
  History,
  Info,
  PackageOpen,
  ShieldCheck,
  Sparkles,
  Store,
  TriangleAlert,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/ui/Sheet';
import { Switch } from '../components/ui/Switch';
import { EmptyState } from '../components/ui/EmptyState';
import { TxnRow } from '../components/TxnRow';
import { PosBridgeArt } from '../components/illustrations/Illustrations';
import { useStore } from '../store/useStore';
import { useUi } from '../store/useUi';
import {
  activeSources,
  commissionUsd,
  feeAmountForDestination,
  relativeTime,
  sourceById,
  txnUsd,
} from '../lib/finance';
import { parseAresInput, type AresSourceKind, type ParsedAres } from '../lib/aresImport';
import { fmt, fmtUsd, num, parseAmount } from '../lib/money';
import { cx } from '../lib/utils';

const KIND_LABEL: Record<AresSourceKind, string> = {
  'pos-db': 'Base local del POS (ares_inventory_db)',
  'inventory-export': 'Exportación de inventario',
  'clients-csv': 'Clientes CSV del POS',
  'aureo-sync': 'Archivo puente de Áureo',
};

const PASTE_PLACEHOLDER = `Pega aquí el JSON de Ares Inventory o el CSV de clientes.

Ejemplo CSV:
tipo,documento,nombre
V,12345678,María González
J,30123456,Bodegón El Sol

Ejemplo JSON:
{"facturas":[...],"clients":[...],"products":[...]}`;

interface PreviewState {
  parsed: ParsedAres;
  fileName: string;
}

export function Ares() {
  const navigate = useNavigate();
  const profiles = useStore((s) => s.profiles);
  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const txns = useStore((s) => s.txns);
  const fx = useStore((s) => s.fx);
  const display = useStore((s) => s.settings.baseDisplay);
  const aresSettings = useStore((s) => s.settings.ares);
  const ares = useStore((s) => s.ares);
  const setAresSettings = useStore((s) => s.setAresSettings);
  const importAresData = useStore((s) => s.importAresData);
  const openTxnDetail = useUi((s) => s.openTxnDetail);
  const toast = useUi((s) => s.toast);

  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteError, setPasteError] = useState('');
  const [howOpen, setHowOpen] = useState(false);
  const [feePctStr, setFeePctStr] = useState(aresSettings.feePercent > 0 ? String(aresSettings.feePercent).replace('.', ',') : '');

  const now = useMemo(() => new Date(), [txns.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const miniDb = useMemo(() => ({ accounts, cards, fx }), [accounts, cards, fx]);
  const liveAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts]);
  const allSources = useMemo(() => activeSources({ accounts, cards }), [accounts, cards]);

  /** Caja existente que el puente reutilizaría si no hay cuenta fijada. */
  const defaultCaja = useMemo(
    () =>
      liveAccounts.find((a) => a.provider === 'Ares Inventory' || /caja\s*4r3s/i.test(a.name)) ??
      liveAccounts[0],
    [liveAccounts],
  );
  const selectedAccountId = aresSettings.accountId && liveAccounts.some((a) => a.id === aresSettings.accountId)
    ? aresSettings.accountId
    : (defaultCaja?.id ?? '');
  const resolvedAccount = liveAccounts.find((a) => a.id === (aresSettings.accountId ?? selectedAccountId));
  const feeDest = aresSettings.feeAccountId ? sourceById({ accounts, cards }, aresSettings.feeAccountId) : undefined;
  const feePct = aresSettings.feePercent || 0;

  const posTxns = useMemo(
    () =>
      txns
        .filter((t) => t.type === 'income' && t.posInvoiceId?.startsWith('ares:'))
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [txns],
  );
  const posTotalUsd = useMemo(() => posTxns.reduce((s, t) => s + txnUsd(miniDb, t), 0), [posTxns, miniDb]);
  const feesFromLogs = useMemo(() => ares.imports.reduce((s, l) => s + l.feesUsd, 0), [ares.imports]);

  const lowStock = useMemo(
    () => ares.products.filter((p) => p.stock <= 10).sort((a, b) => a.stock - b.stock),
    [ares.products],
  );

  const existingInvoiceKeys = useMemo(
    () => new Set(txns.map((t) => t.posInvoiceId).filter((k): k is string => Boolean(k))),
    [txns],
  );

  const parseFile = async (file: File) => {
    try {
      const text = await file.text();
      if (!text.trim()) {
        toast('El archivo está vacío.', 'error');
        return;
      }
      const parsed = parseAresInput(text, file.name);
      if (!parsed.invoices.length && !parsed.clients.length && !parsed.products.length) {
        toast('No se encontraron facturas, clientes ni productos en el archivo.', 'error');
        return;
      }
      setPreview({ parsed, fileName: file.name });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'No se pudo leer el archivo.', 'error');
    }
  };

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void parseFile(file);
  };

  const handlePastePreview = () => {
    if (!pasteText.trim()) {
      setPasteError('Pega el contenido del archivo o base de datos del POS.');
      return;
    }
    try {
      const parsed = parseAresInput(pasteText, 'datos-pegados.txt');
      if (!parsed.invoices.length && !parsed.clients.length && !parsed.products.length) {
        setPasteError('No se reconocieron facturas, clientes ni productos en el texto pegado.');
        return;
      }
      setPasteError('');
      setPreview({ parsed, fileName: 'Datos pegados' });
      setPasteOpen(false);
    } catch (err) {
      setPasteError(err instanceof Error ? err.message : 'No se pudieron interpretar los datos.');
    }
  };

  const runImport = () => {
    if (!preview) return;
    const res = importAresData(preview.parsed, preview.fileName);
    setPreview(null);
    const parts: string[] = [];
    if (res.imported > 0) {
      parts.push(
        `${res.imported} ${res.imported === 1 ? 'venta importada' : 'ventas importadas'} por ${fmtUsd(res.totalUsd, display, fx)} en ${res.accountName}`,
      );
    } else if (preview.parsed.invoices.length > 0) {
      parts.push('Sin facturas nuevas');
    }
    if (res.skipped > 0) parts.push(`${res.skipped} ${res.skipped === 1 ? 'ya existía' : 'ya existían'}`);
    if (res.feesUsd > 0) parts.push(`comisión POS ${fmtUsd(res.feesUsd, display, fx)}`);
    if (res.newClients > 0) parts.push(`${res.newClients} ${res.newClients === 1 ? 'cliente' : 'clientes'}`);
    if (res.newProducts > 0) parts.push(`${res.newProducts} ${res.newProducts === 1 ? 'producto' : 'productos'}`);
    if (res.createdAccount) parts.push(`se creó «${res.accountName}»`);
    const changed = res.imported > 0 || res.newClients > 0 || res.newProducts > 0;
    toast(changed ? parts.join(' · ') : 'Estos datos ya estaban en Áureo. No se duplicó nada.', changed ? 'success' : 'info');
  };

  const activePreview = preview?.parsed;
  const previewTotalUsd = activePreview ? activePreview.invoices.reduce((s, inv) => s + inv.totalUsd, 0) : 0;
  const previewAlready = activePreview
    ? activePreview.invoices.filter((inv) => existingInvoiceKeys.has(`ares:${inv.invoiceId}`)).length
    : 0;
  const previewFeeUsd =
    activePreview && feePct > 0 && feeDest
      ? activePreview.invoices.reduce((s, inv) => s + commissionUsd({ fx }, { percent: feePct, fixed: 0, fixedCurrency: 'USD' }, inv.totalUsd), 0)
      : 0;
  const sampleFeeUsd = feePct > 0 ? commissionUsd({ fx }, { percent: feePct, fixed: 0, fixedCurrency: 'USD' }, 100) : 0;
  const sampleFeeDest = feeDest && feePct > 0 ? feeAmountForDestination(miniDb, sampleFeeUsd, feeDest.id) : 0;

  const commitFeePct = (raw: string) => {
    setFeePctStr(raw);
    const value = parseAmount(raw);
    const clamped = value <= 0 ? 0 : Math.min(50, Math.round(value * 100) / 100);
    setAresSettings({ feePercent: clamped });
  };

  return (
    <div className="screen ares-screen">
      <ScreenHeader
        eyebrow="Punto de venta 4R3S"
        title="4R3S Inventory"
        subtitle="Trae tus facturas, clientes y productos desde Ares Inventory Desktop. Las ventas se registran en tu cuenta del POS sin duplicarse."
        action={
          <button type="button" className="btn btn--soft btn--sm" onClick={() => fileRef.current?.click()}>
            <Upload size={15} /> Importar
          </button>
        }
      />
      <input
        ref={fileRef}
        type="file"
        accept=".json,.csv,application/json,text/csv,text/plain"
        className="sr-only"
        onChange={handleFile}
        aria-label="Elegir archivo de 4R3S Inventory"
        tabIndex={-1}
      />

      <motion.section
        className="card ares-hero"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="ares-hero__art">
          <PosBridgeArt />
        </div>
        <div className="ares-hero__body">
          <span className={cx('status-pill', aresSettings.enabled && 'is-on')}>
            <i /> {aresSettings.enabled ? 'Puente activo' : 'Sin importar todavía'}
          </span>
          <h2 className="ares-hero__title">Tu POS y tus finanzas, por fin juntos.</h2>
          <p className="ares-hero__text">
            Conecta 4R3S Inventory con Áureo: cada factura se convierte en un ingreso con su comisión POS, y tus clientes y productos quedan a la vista.
          </p>
          <div className="ares-hero__actions">
            <button type="button" className="btn btn--primary" onClick={() => fileRef.current?.click()}>
              <CloudUpload size={17} /> Importar archivo
            </button>
            <button type="button" className="btn btn--soft" onClick={() => { setPasteError(''); setPasteOpen(true); }}>
              <ClipboardPaste size={16} /> Pegar datos
            </button>
          </div>
        </div>
        <div className="ares-stats">
          <div className="ares-stat">
            <span className="ares-stat__label">Facturas importadas</span>
            <strong className="ares-stat__value">{posTxns.length}</strong>
            <small>{aresSettings.lastImportAt ? `Última: ${relativeTime(aresSettings.lastImportAt, now)}` : 'Aún sin importar'}</small>
          </div>
          <div className="ares-stat">
            <span className="ares-stat__label">Ventas registradas</span>
            <strong className="ares-stat__value">{fmtUsd(posTotalUsd, display, fx)}</strong>
            <small>{fmtUsd(posTotalUsd, 'USD', fx)} USD</small>
          </div>
          <div className="ares-stat">
            <span className="ares-stat__label">Comisiones POS</span>
            <strong className="ares-stat__value is-fee">{fmtUsd(feesFromLogs, display, fx)}</strong>
            <small>{feePct > 0 ? `${num(feePct, 2)} % por venta` : 'Sin comisión configurada'}</small>
          </div>
          <div className="ares-stat">
            <span className="ares-stat__label">Catálogo</span>
            <strong className="ares-stat__value">{ares.products.length}</strong>
            <small>{ares.clients.length} {ares.clients.length === 1 ? 'cliente' : 'clientes'}</small>
          </div>
        </div>
      </motion.section>

      {/* Configuración del puente */}
      <section className="card ares-config">
        <div className="ares-config__head">
          <div>
            <p className="eyebrow">Conexión</p>
            <h2 className="card__title">Configuración del puente</h2>
          </div>
          <label className="ares-config__toggle">
            <span>{aresSettings.enabled ? 'Activo' : 'Pausado'}</span>
            <Switch
              checked={aresSettings.enabled}
              onChange={(v) => {
                setAresSettings({ enabled: v });
                toast(v ? 'Puente con 4R3S Inventory activado.' : 'Puente pausado. Puedes reactivarlo cuando quieras.', v ? 'success' : 'info');
              }}
              label="Puente con 4R3S Inventory activo"
            />
          </label>
        </div>

        <div className="form">
          <label className="field">
            <span className="field__label">Cuenta donde entran las ventas del POS</span>
            <div className="select-wrap">
              <select
                className="field__select"
                value={selectedAccountId}
                onChange={(e) => setAresSettings({ accountId: e.target.value || undefined })}
              >
                {!resolvedAccount && <option value="">Crear «Caja 4R3S POS» automáticamente</option>}
                {liveAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {a.currency}{a.provider === 'Ares Inventory' ? ' · Ares Inventory' : ''}
                  </option>
                ))}
              </select>
            </div>
            <span className="field__hint">
              {aresSettings.accountId
                ? 'Las nuevas ventas se abonarán en esta cuenta.'
                : 'Detección automática: si existe una caja del POS se reutiliza; si no, se crea al importar.'}
            </span>
          </label>

          <div className="form-grid">
            <label className="field">
              <span className="field__label">Comisión POS <em>(% por venta)</em></span>
              <div className="amount-input amount-input--sm">
                <input
                  className="amount-input__field"
                  inputMode="decimal"
                  placeholder="0"
                  value={feePctStr}
                  onChange={(e) => commitFeePct(e.target.value)}
                  aria-label="Porcentaje de comisión POS"
                />
                <span className="amount-input__suffix">%</span>
              </div>
            </label>
            <label className="field">
              <span className="field__label">Cuenta de la comisión</span>
              <div className="select-wrap">
                <select
                  className="field__select"
                  value={aresSettings.feeAccountId ?? ''}
                  onChange={(e) => setAresSettings({ feeAccountId: e.target.value || undefined })}
                >
                  <option value="">Sin cuenta de comisión</option>
                  {profiles.map((p) => {
                    const items = allSources.filter((s) => s.profileId === p.id);
                    if (!items.length) return null;
                    return (
                      <optgroup key={p.id} label={p.name}>
                        {items.map((s) => (
                          <option key={s.id} value={s.id}>{s.name} · {s.currency}</option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </div>
            </label>
          </div>

          {feePct > 0 && feeDest ? (
            <div className="fee-preview fee-preview--compact">
              <div className="fee-preview__row">
                <span>Por cada $100 vendidos cobras</span>
                <strong>{fmtUsd(sampleFeeUsd, display, fx)}</strong>
              </div>
              <p className="fee-preview__detail">
                Se abona en <strong>{feeDest.name}</strong>
                {feeDest.currency !== 'USD' ? ` como ${fmt(sampleFeeDest, feeDest.currency)}` : ''}. Cada venta importada crea su comisión vinculada.
              </p>
            </div>
          ) : feePct > 0 ? (
            <p className="field__hint field__hint--warn">
              <TriangleAlert size={13} /> Elige una cuenta de comisión para que se cobre el {num(feePct, 2)} % en cada venta.
            </p>
          ) : (
            <p className="field__hint">
              Con comisión en 0 % las ventas se importan sin cobro. Escribe un porcentaje para generar comisiones automáticas.
            </p>
          )}
        </div>
      </section>

      {/* Últimas ventas importadas */}
      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Desde tu punto de venta</p>
            <h2 className="section-title">Ventas del POS</h2>
          </div>
          {posTxns.length > 0 && resolvedAccount && (
            <button
              type="button"
              className="link-btn"
              onClick={() => navigate(`/movimientos?source=${resolvedAccount.id}&periodo=all`)}
            >
              Ver todas <ChevronRight size={15} />
            </button>
          )}
        </div>
        {posTxns.length > 0 ? (
          <div className="card txn-card">
            {posTxns.slice(0, 6).map((t, i) => (
              <TxnRow key={t.id} txn={t} index={i} showDate onClick={() => openTxnDetail(t.id)} />
            ))}
          </div>
        ) : (
          <div className="card">
            <EmptyState
              compact
              icon={<Store size={22} />}
              title="Aún no hay ventas del POS"
              text="Importa la base local de 4R3S Inventory, una exportación de inventario o el CSV de clientes. Cada factura entra como venta a tu cuenta del POS."
              action={
                <div className="empty__actions-row">
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => fileRef.current?.click()}>
                    <CloudUpload size={15} /> Elegir archivo
                  </button>
                  <button type="button" className="btn btn--soft btn--sm" onClick={() => { setPasteError(''); setPasteOpen(true); }}>
                    <ClipboardPaste size={15} /> Pegar datos
                  </button>
                </div>
              }
            />
          </div>
        )}
      </section>

      {/* Inventario y clientes */}
      {(ares.products.length > 0 || ares.clients.length > 0) && (
        <div className="ares-grid">
          {ares.products.length > 0 && (
            <section className="card ares-mini">
              <div className="ares-mini__head">
                <span className="ares-mini__icon ares-mini__icon--warn"><Boxes size={18} /></span>
                <div>
                  <h3 className="ares-mini__title">Stock bajo</h3>
                  <p className="ares-mini__sub">{lowStock.length > 0 ? `${lowStock.length} con 10 unidades o menos` : 'Todo con stock suficiente'}</p>
                </div>
              </div>
              {lowStock.length > 0 ? (
                <ul className="stock-list">
                  {lowStock.slice(0, 6).map((p) => (
                    <li key={p.id} className="stock-row">
                      <span className="stock-row__main">
                        <strong>{p.nombre}</strong>
                        <small>{p.codigo || p.id}{p.categoria ? ` · ${p.categoria}` : ''} · {fmtUsd(p.precioUsd, display, fx)}</small>
                      </span>
                      <span className={cx('stock-badge', p.stock <= 0 ? 'is-out' : p.stock <= 5 ? 'is-low' : 'is-mid')}>
                        {p.stock <= 0 ? 'Agotado' : `${num(p.stock, 0)} uds`}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="ares-mini__empty">
                  <CheckCircle2 size={15} /> Ningún producto tiene 10 unidades o menos. Tu inventario está saludable.
                </p>
              )}
            </section>
          )}

          {ares.clients.length > 0 && (
            <section className="card ares-mini">
              <div className="ares-mini__head">
                <span className="ares-mini__icon"><Users size={18} /></span>
                <div>
                  <h3 className="ares-mini__title">Clientes del POS</h3>
                  <p className="ares-mini__sub">{ares.clients.length} {ares.clients.length === 1 ? 'registrado' : 'registrados'}</p>
                </div>
              </div>
              <ul className="client-list">
                {ares.clients.slice(0, 8).map((c, i) => (
                  <li key={`${c.documento}-${c.nombre}-${i}`} className="client-row">
                    <span className="client-row__badge">{c.tipo}-{c.documento || '—'}</span>
                    <span className="client-row__name">{c.nombre}</span>
                  </li>
                ))}
              </ul>
              {ares.clients.length > 8 && (
                <p className="ares-mini__more">y {ares.clients.length - 8} clientes más guardados en tu dispositivo.</p>
              )}
            </section>
          )}
        </div>
      )}

      {/* Historial de importaciones */}
      {ares.imports.length > 0 && (
        <section className="section">
          <div className="section-head">
            <div>
              <p className="eyebrow">Trazabilidad</p>
              <h2 className="section-title">Importaciones recientes</h2>
            </div>
          </div>
          <div className="card import-log">
            {ares.imports.slice(0, 5).map((log) => (
              <div key={log.id} className="import-row">
                <span className="import-row__icon"><History size={16} /></span>
                <div className="import-row__main">
                  <strong className="import-row__file">{log.fileName}</strong>
                  <span className="import-row__meta">
                    {relativeTime(log.at, now)} · {log.invoices} {log.invoices === 1 ? 'factura' : 'facturas'}
                    {log.skipped > 0 ? ` · ${log.skipped} omitidas` : ''}
                    {log.clients > 0 ? ` · +${log.clients} clientes` : ''}
                    {log.products > 0 ? ` · +${log.products} productos` : ''}
                  </span>
                </div>
                <div className="import-row__right">
                  <strong>{fmtUsd(log.totalUsd, display, fx)}</strong>
                  {log.feesUsd > 0 && <small>Comisión {fmtUsd(log.feesUsd, display, fx)}</small>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <button type="button" className="btn btn--soft btn--full how-btn" onClick={() => setHowOpen(true)}>
        <HelpCircle size={17} /> ¿Cómo conecto mi 4R3S Inventory? <ArrowRight size={16} />
      </button>

      <p className="screen-footnote">
        <Sparkles size={12} /> Los archivos se procesan en tu dispositivo; nada se envía a internet. Cada factura se identifica por su número para no duplicarse.
      </p>

      {/* Hoja: pegar datos */}
      <Sheet
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        title="Pegar datos del POS"
        subtitle="Pega el contenido de la base local, la exportación de inventario o el CSV de clientes."
        footer={
          <div className="sheet-actions">
            <button type="button" className="btn btn--ghost" onClick={() => setPasteOpen(false)}>Cancelar</button>
            <button type="button" className="btn btn--primary btn--grow" onClick={handlePastePreview} disabled={!pasteText.trim()}>
              <FileJson size={16} /> Analizar datos
            </button>
          </div>
        }
      >
        <div className="form">
          <label className="field">
            <span className="field__label">Contenido del archivo</span>
            <textarea
              className="field__input field__textarea paste-area"
              rows={10}
              placeholder={PASTE_PLACEHOLDER}
              value={pasteText}
              onChange={(e) => { setPasteText(e.target.value); setPasteError(''); }}
              spellCheck={false}
              autoComplete="off"
            />
          </label>
          {pasteError && (
            <p className="form-error" role="alert">
              <CircleAlert size={15} /> {pasteError}
            </p>
          )}
          <p className="field__hint">
            Formatos aceptados: JSON con <code>facturas</code>, <code>clients</code>/<code>clientes</code> y/o <code>products</code>, o CSV <code>tipo,documento,nombre</code>.
          </p>
        </div>
      </Sheet>

      {/* Hoja: vista previa */}
      <Sheet
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title="Vista previa de importación"
        subtitle={preview ? `${preview.fileName} · se procesa en tu dispositivo` : undefined}
        footer={
          <div className="sheet-actions">
            <button type="button" className="btn btn--ghost" onClick={() => setPreview(null)}>Cancelar</button>
            <button type="button" className="btn btn--primary btn--grow" onClick={runImport}>
              <CloudUpload size={16} /> Importar a Áureo
            </button>
          </div>
        }
      >
        {activePreview && (
          <div className="preview">
            <div className="preview__kind">
              <span className="preview__kind-tag"><FileCode2 size={14} /> {KIND_LABEL[activePreview.kind]}</span>
              <span className="preview__file">{preview?.fileName}</span>
            </div>

            <div className="preview__stats">
              <div>
                <span>Facturas</span>
                <strong>{activePreview.invoices.length}</strong>
              </div>
              <div>
                <span>Clientes</span>
                <strong>{activePreview.clients.length}</strong>
              </div>
              <div>
                <span>Productos</span>
                <strong>{activePreview.products.length}</strong>
              </div>
            </div>

            {activePreview.invoices.length > 0 && (
              <div className="preview__list">
                <p className="preview__label">
                  Ventas detectadas · <strong>{fmtUsd(previewTotalUsd, display, fx)}</strong>
                </p>
                {activePreview.invoices.slice(0, 4).map((inv) => (
                  <div key={inv.invoiceId} className="preview__row">
                    <span>
                      <strong>#{inv.invoiceId}</strong> · {inv.clientName}
                    </span>
                    <strong>{fmtUsd(inv.totalUsd, display, fx)}</strong>
                  </div>
                ))}
                {activePreview.invoices.length > 4 && (
                  <p className="preview__more">y {activePreview.invoices.length - 4} facturas más…</p>
                )}
                {previewAlready > 0 && (
                  <p className="preview__warn">
                    <Info size={14} /> {previewAlready} de {activePreview.invoices.length} ya {previewAlready === 1 ? 'existe' : 'existen'} en Áureo y se {previewAlready === 1 ? 'omitirá' : 'omitirán'} sin duplicarse.
                  </p>
                )}
              </div>
            )}

            <div className="preview__dest">
              <p>
                <Store size={15} />
                <span>
                  {activePreview.invoices.length > 0 ? (
                    <>
                      Las ventas nuevas se registrarán como ingresos en{' '}
                      <strong>{resolvedAccount?.name ?? 'Caja 4R3S POS (se creará al importar)'}</strong>, categoría «Ventas POS».
                    </>
                  ) : (
                    'Este archivo no trae facturas: se actualizarán clientes y/o productos.'
                  )}
                </span>
              </p>
              {previewFeeUsd > 0 && feeDest && (
                <p>
                  <Wallet size={15} />
                  <span>
                    Se cobrará una comisión POS en <strong>{feeDest.name}</strong>: <strong>{fmtUsd(previewFeeUsd, display, fx)}</strong> ({num(feePct, 2)} % de las ventas nuevas).
                  </span>
                </p>
              )}
              {activePreview.invoices.length > 0 && feePct > 0 && !feeDest && (
                <p className="is-warn">
                  <TriangleAlert size={15} />
                  <span>No hay cuenta de comisión configurada: las ventas se importarán sin comisión POS.</span>
                </p>
              )}
              <p>
                <ShieldCheck size={15} />
                <span>Puedes eliminar cualquier venta importada desde su detalle. La comisión vinculada se elimina junto con ella.</span>
              </p>
            </div>
          </div>
        )}
      </Sheet>

      {/* Hoja: cómo conectar */}
      <Sheet
        open={howOpen}
        onClose={() => setHowOpen(false)}
        title="Conectar con 4R3S Inventory"
        subtitle="Tres formas de traer tus datos del POS, sin instalar nada más."
        footer={
          <button type="button" className="btn btn--primary btn--full" onClick={() => setHowOpen(false)}>
            Entendido
          </button>
        }
      >
        <div className="how">
          <ol className="how-steps">
            <li>
              <span className="how-steps__num">1</span>
              <div>
                <strong>Exporta desde tu POS</strong>
                <p>
                  En tu PC con Ares Inventory Desktop usa el respaldo JSON (la base local <code>ares_inventory_db</code> con <code>facturas</code>, <code>clients</code> y <code>products</code>) o la exportación de inventario. También sirve <code>data/clientes.csv</code>.
                </p>
              </div>
            </li>
            <li>
              <span className="how-steps__num">2</span>
              <div>
                <strong>O genera el archivo puente</strong>
                <p>Desde la carpeta de Áureo, en la PC donde tienes el POS:</p>
                <code className="how-code">npm run bridge -- --pos /ruta/a/tu/pos</code>
                <p>
                  Crea <code>ares-sync.aureo.json</code> con facturas, clientes y productos listos para importar.
                </p>
              </div>
            </li>
            <li>
              <span className="how-steps__num">3</span>
              <div>
                <strong>Impórtalo aquí</strong>
                <p>
                  Toca «Importar archivo» o «Pegar datos», revisa la vista previa y confirma. Áureo detecta automáticamente el formato.
                </p>
              </div>
            </li>
          </ol>

          <div className="how-note">
            <PackageOpen size={17} />
            <p>
              <strong>Sin duplicados:</strong> cada factura se identifica como <code>ares:&lt;número&gt;</code>. Si vuelves a importar el mismo archivo, las facturas ya cargadas se omiten y solo se agregan las nuevas.
            </p>
          </div>
          <div className="how-note">
            <Clock size={17} />
            <p>
              <strong>Comisión POS automática:</strong> si defines un porcentaje y una cuenta de comisión, cada venta nueva genera además su comisión vinculada, igual que al usar «Aplicar comisión» en un movimiento.
            </p>
          </div>
          <div className="how-note">
            <ShieldCheck size={17} />
            <p>
              <strong>100 % local:</strong> el archivo se lee en tu teléfono o navegador. Nada se sube a servidores. En Android, el selector de archivos del sistema abre tu almacenamiento o tu nube.
            </p>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
