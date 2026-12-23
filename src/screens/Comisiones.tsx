import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  Calculator,
  ChevronRight,
  HandCoins,
  Pencil,
  Percent,
  Plus,
  Save,
  Send,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Zap,
} from 'lucide-react';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/ui/Sheet';
import { Switch } from '../components/ui/Switch';
import { EmptyState } from '../components/ui/EmptyState';
import { TxnRow } from '../components/TxnRow';
import { useStore } from '../store/useStore';
import { useUi } from '../store/useUi';
import {
  activeSources,
  addMonths,
  commissionSummary,
  commissionUsd,
  endOfMonth,
  feeAmountForDestination,
  sourceById,
  sourceColor,
  startOfMonth,
  type CommissionSummary,
} from '../lib/finance';
import { fmtTriple } from '../lib/localAssistant';
import { renderInline } from '../components/RichText';
import { fmt, fmtUsd, num, parseAmount } from '../lib/money';
import { CURRENCIES, CURRENCY_META } from '../lib/money';
import { FEE_TRIGGERS } from '../lib/defaults';
import { cx } from '../lib/utils';
import type { CurrencyCode, FeeRule, FeeTrigger } from '../lib/types';

const TRIGGER_ICON: Record<FeeTrigger, typeof Zap> = {
  recarga: Zap,
  retiro: Banknote,
  cambio: ArrowLeftRight,
  venta: Store,
  transferencia: Send,
  otro: HandCoins,
};

function triggerLabel(trigger: FeeTrigger): string {
  return FEE_TRIGGERS.find((t) => t.id === trigger)?.label ?? 'Otro';
}

function formulaOf(rule: Pick<FeeRule, 'percent' | 'fixed' | 'fixedCurrency'>): string {
  const pct = rule.percent > 0 ? `${num(rule.percent, 2).replace(/[,.]00$/, '')} %` : '';
  const fixed = rule.fixed > 0 ? fmt(rule.fixed, rule.fixedCurrency) : '';
  if (pct && fixed) return `${pct} + ${fixed}`;
  return pct || fixed || '0 %';
}

const QUICK_BASES = [20, 50, 100, 200, 500];

export function Comisiones() {
  const navigate = useNavigate();
  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const txns = useStore((s) => s.txns);
  const feeRules = useStore((s) => s.feeRules);
  const fx = useStore((s) => s.fx);
  const display = useStore((s) => s.settings.baseDisplay);
  const saveFeeRule = useStore((s) => s.saveFeeRule);
  const openTxnSheet = useUi((s) => s.openTxnSheet);
  const openTxnDetail = useUi((s) => s.openTxnDetail);
  const toast = useUi((s) => s.toast);

  const [simRuleId, setSimRuleId] = useState('');
  const [simAmountStr, setSimAmountStr] = useState('100');
  const [form, setForm] = useState<{ open: boolean; editId?: string | null }>({ open: false });

  const now = useMemo(() => new Date(), [txns.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const db = useMemo(
    () => ({ accounts, cards, txns, feeRules, fx }),
    [accounts, cards, txns, feeRules, fx],
  );
  const range = useMemo(() => ({ from: startOfMonth(now), to: endOfMonth(now) }), [now]);
  const month: CommissionSummary = useMemo(() => commissionSummary(db, range.from, range.to), [db, range]); // eslint-disable-line react-hooks/exhaustive-deps
  const prevMonth: CommissionSummary = useMemo(() => {
    const start = addMonths(range.from, -1);
    return commissionSummary(db, start, endOfMonth(start));
  }, [db, range]); // eslint-disable-line react-hooks/exhaustive-deps

  const deltaPct = prevMonth.totalUsd > 0 ? ((month.totalUsd - prevMonth.totalUsd) / prevMonth.totalUsd) * 100 : null;
  const monthName = new Intl.DateTimeFormat('es-VE', { month: 'long' }).format(now);
  const activeRules = feeRules.filter((r) => r.active);
  const sources = useMemo(() => activeSources({ accounts, cards }), [accounts, cards]);
  const profiles = useStore((s) => s.profiles);

  useEffect(() => {
    if (!feeRules.length) {
      if (simRuleId) setSimRuleId('');
      return;
    }
    if (!feeRules.some((r) => r.id === simRuleId)) {
      setSimRuleId((feeRules.find((r) => r.active) ?? feeRules[0]).id);
    }
  }, [feeRules, simRuleId]);

  const simRule = feeRules.find((r) => r.id === simRuleId) ?? feeRules.find((r) => r.active) ?? feeRules[0];
  const simBase = parseAmount(simAmountStr);
  const simFeeUsd = simRule && simBase > 0 ? commissionUsd(db, simRule, simBase) : 0;
  const simDest = simRule ? sourceById(db, simRule.destinationSourceId) : undefined;
  const simDestAmount = simRule ? feeAmountForDestination(db, simFeeUsd, simRule.destinationSourceId) : 0;

  const recentFees = useMemo(
    () =>
      txns
        .filter((t) => t.type === 'fee')
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 6),
    [txns],
  );

  const toggleRule = (rule: FeeRule) => {
    const next = !rule.active;
    saveFeeRule(
      {
        name: rule.name,
        percent: rule.percent,
        fixed: rule.fixed,
        fixedCurrency: rule.fixedCurrency,
        trigger: rule.trigger,
        destinationSourceId: rule.destinationSourceId,
        active: next,
        note: rule.note,
      },
      rule.id,
    );
    toast(next ? `Regla «${rule.name}» activada.` : `Regla «${rule.name}» pausada.`, next ? 'success' : 'info');
  };

  const canCharge = (rule: FeeRule) => Boolean(sourceById(db, rule.destinationSourceId));

  return (
    <div className="screen comisiones-screen">
      <ScreenHeader
        eyebrow="Ingresos por servicios"
        title="Comisiones"
        subtitle="Crea reglas de porcentaje y monto fijo, simula cuánto cobras y registra cada cobro vinculado a su cuenta destino."
        action={
          <button type="button" className="btn btn--soft btn--sm" onClick={() => setForm({ open: true, editId: null })}>
            <Plus size={15} /> Regla
          </button>
        }
      />

      <motion.section
        className="hero-card commission-hero"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        <span className="hero-card__glow" aria-hidden="true" />
        <span className="hero-card__ring hero-card__ring--a" aria-hidden="true" />
        <div className="commission-hero__top">
          <span className="hero-card__label">
            Comisiones cobradas · {monthName} {now.getFullYear()}
          </span>
          {deltaPct !== null && Math.abs(deltaPct) >= 0.05 && (
            <span className={cx('delta-chip', deltaPct >= 0 ? 'delta-chip--up' : 'delta-chip--down')}>
              {deltaPct >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
              {num(Math.abs(deltaPct), 0)} % vs. mes pasado
            </span>
          )}
        </div>
        <p className="commission-hero__value">{fmtUsd(month.totalUsd, display, fx)}</p>
        <p className="commission-hero__alt">{renderInline(fmtTriple(db, month.totalUsd))}</p>
        <div className="commission-hero__stats">
          <div>
            <span>Cobros este mes</span>
            <strong>{month.count}</strong>
          </div>
          <div>
            <span>Reglas activas</span>
            <strong>{activeRules.length}</strong>
          </div>
          <div>
            <span>Mes pasado</span>
            <strong>{fmtUsd(prevMonth.totalUsd, display, fx)}</strong>
          </div>
        </div>
      </motion.section>

      {feeRules.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<HandCoins size={23} />}
            title="Aún no tienes reglas de comisión"
            text="Crea una regla, por ejemplo «Recarga Binance: 3 %», y úsala al registrar gastos, ingresos, transferencias o comisiones directas."
            action={
              <button type="button" className="btn btn--primary" onClick={() => setForm({ open: true, editId: null })}>
                <Plus size={16} /> Crear mi primera regla
              </button>
            }
          />
        </div>
      ) : (
        <>
          <section className="card sim-card">
            <div className="sim-card__head">
              <span className="sim-card__icon">
                <Calculator size={19} />
              </span>
              <div>
                <h2 className="card__title">Simulador de comisión</h2>
                <p className="sim-card__sub">Elige una regla y escribe el monto base: verás cuánto cobras y cuánto llega a tu cuenta.</p>
              </div>
            </div>

            <div className="form">
              <label className="field">
                <span className="field__label">Regla de comisión</span>
                <div className="select-wrap">
                  <select className="field__select" value={simRule?.id ?? ''} onChange={(e) => setSimRuleId(e.target.value)}>
                    {feeRules.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} · {formulaOf(r)}
                        {r.active ? '' : ' (pausada)'}
                      </option>
                    ))}
                  </select>
                </div>
              </label>

              <label className="field">
                <span className="field__label">Monto base <em>(USD)</em></span>
                <div className="amount-input">
                  <span className="amount-input__cur">$</span>
                  <input
                    className="amount-input__field"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={simAmountStr}
                    onChange={(e) => setSimAmountStr(e.target.value)}
                    aria-label="Monto base en dólares para simular la comisión"
                  />
                  <span className="amount-input__suffix">USD</span>
                </div>
              </label>

              <div className="quick-amounts" role="group" aria-label="Montos rápidos">
                {QUICK_BASES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={cx('chip chip--sm', Math.abs(simBase - v) < 0.001 && 'is-active')}
                    onClick={() => setSimAmountStr(String(v))}
                  >
                    ${v}
                  </button>
                ))}
              </div>

              {simRule ? (
                <div className="sim-result" aria-live="polite">
                  <div className="sim-result__main">
                    <div>
                      <span className="sim-result__label">Comisión a cobrar</span>
                      <p className="sim-result__value">{fmtUsd(simFeeUsd, display, fx)}</p>
                    </div>
                    <span className="sim-result__badge">
                      <Percent size={13} /> {formulaOf(simRule)}
                    </span>
                  </div>
                  <p className="sim-result__alt">{renderInline(fmtTriple(db, simFeeUsd))}</p>
                  <div className="sim-result__detail">
                    <span>
                      Cuenta destino: <strong>{simDest?.name ?? 'No disponible (edita la regla)'}</strong>
                    </span>
                    {simDest && simDest.currency !== 'USD' && simFeeUsd > 0 && (
                      <span>
                        Se abona: <strong>{fmt(simDestAmount, simDest.currency)}</strong>
                      </span>
                    )}
                    <span>Disparador: {triggerLabel(simRule.trigger)}</span>
                  </div>
                </div>
              ) : (
                <p className="field__hint">Elige una regla para simular.</p>
              )}

              <button
                type="button"
                className="btn btn--primary btn--full"
                disabled={!simRule || !canCharge(simRule)}
                onClick={() => simRule && openTxnSheet({ type: 'fee', presetRuleId: simRule.id })}
              >
                <HandCoins size={17} /> Registrar esta comisión
              </button>
              <button
                type="button"
                className="btn btn--soft btn--full"
                disabled={!simRule}
                onClick={() =>
                  simRule &&
                  openTxnSheet({
                    type: 'expense',
                    presetRuleId: simRule.id,
                  })
                }
              >
                <ArrowUpRight size={16} /> Aplicar comisión a un gasto
              </button>
            </div>
          </section>

          <section className="section">
            <div className="section-head">
              <div>
                <p className="eyebrow">Tus tarifas</p>
                <h2 className="section-title">Reglas de comisión</h2>
              </div>
              <button type="button" className="link-btn" onClick={() => setForm({ open: true, editId: null })}>
                <Plus size={15} /> Nueva regla
              </button>
            </div>

            <div className="rule-list">
              {feeRules.map((rule, i) => {
                const Icon = TRIGGER_ICON[rule.trigger] ?? HandCoins;
                const dest = sourceById(db, rule.destinationSourceId);
                const sampleUsd = commissionUsd(db, rule, 100);
                return (
                  <motion.article
                    key={rule.id}
                    className={cx('card rule-card', !rule.active && 'is-paused')}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                  >
                    <div className="rule-card__head">
                      <span className="rule-card__icon">
                        <Icon size={19} />
                      </span>
                      <div className="rule-card__title-wrap">
                        <h3 className="rule-card__name">{rule.name}</h3>
                        <span className="rule-card__badge">{triggerLabel(rule.trigger)}</span>
                      </div>
                      <Switch checked={rule.active} onChange={() => toggleRule(rule)} label={`Activar o pausar ${rule.name}`} />
                    </div>

                    <div className="rule-card__formula">
                      <strong>{formulaOf(rule)}</strong>
                      <span>por cada operación</span>
                    </div>

                    <div className="rule-card__dest">
                      <span className="rule-card__dest-dot" style={{ background: dest ? sourceColor(dest) : 'var(--muted)' }} />
                      {dest ? (
                        <span>
                          Se abona en <strong>{dest.name}</strong> · por cada $100 cobras <strong>{fmtUsd(sampleUsd, display, fx)}</strong>
                        </span>
                      ) : (
                        <span>Cuenta destino no disponible: edita la regla para elegir otra.</span>
                      )}
                    </div>

                    {rule.note && <p className="rule-card__note">{rule.note}</p>}

                    <div className="rule-card__actions">
                      <button
                        type="button"
                        className="btn btn--soft btn--sm"
                        disabled={!canCharge(rule) || !rule.active}
                        onClick={() => openTxnSheet({ type: 'fee', presetRuleId: rule.id })}
                      >
                        <HandCoins size={15} /> Cobrar comisión
                      </button>
                      <button type="button" className="btn btn--ghost btn--sm" onClick={() => setForm({ open: true, editId: rule.id })}>
                        <Pencil size={14} /> Editar
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </section>
        </>
      )}

      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Historial de cobros</p>
            <h2 className="section-title">Comisiones recientes</h2>
          </div>
          {recentFees.length > 0 && (
            <button type="button" className="link-btn" onClick={() => navigate('/movimientos?tipo=fee&periodo=all')}>
              Ver todas <ChevronRight size={15} />
            </button>
          )}
        </div>
        {recentFees.length > 0 ? (
          <div className="card txn-card">
            {recentFees.map((t, i) => (
              <TxnRow key={t.id} txn={t} index={i} onClick={() => openTxnDetail(t.id)} />
            ))}
          </div>
        ) : (
          <div className="card">
            <EmptyState
              compact
              icon={<HandCoins size={20} />}
              title="Aún no has cobrado comisiones"
              text="Usa el simulador o registra un gasto, ingreso o transferencia y activa «Aplicar comisión»."
              action={
                feeRules.length > 0 ? (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => openTxnSheet({ type: 'fee', presetRuleId: feeRules.find((r) => r.active)?.id })}
                  >
                    <HandCoins size={15} /> Cobrar comisión
                  </button>
                ) : undefined
              }
            />
          </div>
        )}
      </section>

      <p className="screen-footnote">
        <Sparkles size={12} /> Las comisiones se guardan en USD y se abonan en la moneda de la cuenta destino usando la valoración configurada.
      </p>

      <RuleFormSheet
        open={form.open}
        editId={form.editId}
        onClose={() => setForm({ open: false })}
        sources={sources}
        profiles={profiles}
      />
    </div>
  );
}

/* ─────────────────────────── Formulario de regla ─────────────────────────── */

function RuleFormSheet({
  open,
  editId,
  onClose,
  sources,
  profiles,
}: {
  open: boolean;
  editId?: string | null;
  onClose: () => void;
  sources: ReturnType<typeof activeSources>;
  profiles: { id: string; name: string; color: string; emoji?: string }[];
}) {
  const feeRules = useStore((s) => s.feeRules);
  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const txns = useStore((s) => s.txns);
  const fx = useStore((s) => s.fx);
  const display = useStore((s) => s.settings.baseDisplay);
  const saveFeeRule = useStore((s) => s.saveFeeRule);
  const deleteFeeRule = useStore((s) => s.deleteFeeRule);
  const toast = useUi((s) => s.toast);

  const [name, setName] = useState('');
  const [percentStr, setPercentStr] = useState('');
  const [fixedStr, setFixedStr] = useState('');
  const [fixedCurrency, setFixedCurrency] = useState<CurrencyCode>('USD');
  const [trigger, setTrigger] = useState<FeeTrigger>('recarga');
  const [destId, setDestId] = useState('');
  const [active, setActive] = useState(true);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirming(false);
    const r = editId ? feeRules.find((x) => x.id === editId) : undefined;
    if (r) {
      setName(r.name);
      setPercentStr(r.percent > 0 ? String(r.percent).replace('.', ',') : '');
      setFixedStr(r.fixed > 0 ? String(r.fixed).replace('.', ',') : '');
      setFixedCurrency(r.fixedCurrency);
      setTrigger(r.trigger);
      setDestId(r.destinationSourceId);
      setActive(r.active);
      setNote(r.note ?? '');
    } else {
      setName('');
      setPercentStr('');
      setFixedStr('');
      setFixedCurrency('USD');
      setTrigger('recarga');
      setDestId(sources[0]?.id ?? '');
      setActive(true);
      setNote('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editId]);

  const percent = parseAmount(percentStr);
  const fixed = parseAmount(fixedStr);
  const db = { accounts, cards, fx };
  const dest = sourceById(db, destId);
  const sampleUsd = commissionUsd(db, { percent: Math.max(0, percent), fixed: Math.max(0, fixed), fixedCurrency }, 100);
  const sampleDest = feeAmountForDestination(db, sampleUsd, destId);
  const usedByTxns = editId ? txns.filter((t) => t.feeRuleId === editId).length : 0;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Escribe un nombre para la regla.');
    if (percent < 0 || fixed < 0) return setError('El porcentaje y el monto fijo no pueden ser negativos.');
    if (percent > 100) return setError('El porcentaje no puede superar 100 %.');
    if (!(percent > 0) && !(fixed > 0)) return setError('Define un porcentaje, un monto fijo o ambos.');
    if (!sourceById(db, destId)) return setError('Elige la cuenta destino donde se abona la comisión.');
    saveFeeRule(
      {
        name: name.trim(),
        percent,
        fixed,
        fixedCurrency,
        trigger,
        destinationSourceId: destId,
        active,
        note: note.trim() || undefined,
      },
      editId ?? undefined,
    );
    toast(editId ? 'Regla actualizada.' : 'Regla de comisión creada.', 'success');
    onClose();
  };

  const handleDelete = () => {
    if (!editId) return;
    deleteFeeRule(editId);
    toast(
      usedByTxns > 0
        ? 'Regla eliminada. Los cobros ya registrados conservan su monto y concepto.'
        : 'Regla eliminada.',
      'info',
    );
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editId ? 'Editar regla de comisión' : 'Nueva regla de comisión'}
      subtitle="Define cuánto cobras y en qué cuenta se abona. Puedes pausarla cuando quieras sin borrarla."
      footer={
        confirming ? (
          <div className="confirm-box">
            <div className="confirm-box__text">
              <TriangleAlert size={17} />
              <span>
                {usedByTxns > 0
                  ? `Esta regla se usó en ${usedByTxns} cobro(s). Si la eliminas, esos cobros se conservan, pero no podrás simulaciones con ella.`
                  : '¿Eliminar esta regla de comisión? Esta acción no se puede deshacer.'}
              </span>
            </div>
            <div className="confirm-box__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setConfirming(false)}>Cancelar</button>
              <button type="button" className="btn btn--danger" onClick={handleDelete}>Sí, eliminar</button>
            </div>
          </div>
        ) : (
          <div className="sheet-actions">
            {editId && (
              <button type="button" className="btn btn--ghost btn--danger-text" onClick={() => setConfirming(true)}>
                <Trash2 size={16} /> Eliminar
              </button>
            )}
            <button type="submit" form="rule-form" className="btn btn--primary btn--grow">
              <Save size={16} /> {editId ? 'Guardar cambios' : 'Crear regla'}
            </button>
          </div>
        )
      }
    >
      <form id="rule-form" className="form" onSubmit={handleSubmit} noValidate>
        <label className="field">
          <span className="field__label">Nombre de la regla</span>
          <input
            className="field__input"
            value={name}
            onChange={(e) => { setName(e.target.value); setError(''); }}
            placeholder="Ej. Recarga Binance, Retiro VNL, Venta POS…"
            maxLength={44}
            autoFocus
          />
        </label>

        <div className="form-grid form-grid--3">
          <label className="field">
            <span className="field__label">% variable</span>
            <input
              className="field__input"
              inputMode="decimal"
              placeholder="3"
              value={percentStr}
              onChange={(e) => { setPercentStr(e.target.value); setError(''); }}
            />
          </label>
          <label className="field">
            <span className="field__label">Monto fijo</span>
            <input
              className="field__input"
              inputMode="decimal"
              placeholder="0"
              value={fixedStr}
              onChange={(e) => { setFixedStr(e.target.value); setError(''); }}
            />
          </label>
          <label className="field">
            <span className="field__label">Moneda del fijo</span>
            <div className="select-wrap">
              <select className="field__select" value={fixedCurrency} onChange={(e) => setFixedCurrency(e.target.value as CurrencyCode)}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>{CURRENCY_META[c].symbol} {c}</option>
                ))}
              </select>
            </div>
          </label>
        </div>
        <p className="field__hint field__hint--tight">
          Deja en blanco el porcentaje o el fijo si solo usas uno. El fijo se convierte a USD con las tasas actuales.
        </p>

        <div className="form-grid">
          <label className="field">
            <span className="field__label">¿Cuándo se cobra?</span>
            <div className="select-wrap">
              <select className="field__select" value={trigger} onChange={(e) => setTrigger(e.target.value as FeeTrigger)}>
                {FEE_TRIGGERS.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </div>
            <span className="field__hint">{FEE_TRIGGERS.find((t) => t.id === trigger)?.hint}</span>
          </label>
          <label className="field">
            <span className="field__label">Cuenta destino</span>
            <div className="select-wrap">
              <select className="field__select" value={destId} onChange={(e) => { setDestId(e.target.value); setError(''); }}>
                <option value="">Elige una cuenta…</option>
                {profiles.map((p) => {
                  const items = sources.filter((s) => s.profileId === p.id);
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

        <div className="fee-preview">
          <div className="fee-preview__row">
            <span>Por cada $100 de base cobras</span>
            <strong>{fmtUsd(sampleUsd, display, fx)}</strong>
          </div>
          <p className="fee-preview__detail">
            {dest ? (
              <>
                Se abona en <strong>{dest.name}</strong>
                {dest.currency !== 'USD' ? ` como ${fmt(sampleDest, dest.currency)}` : ''} · {renderInline(fmtTriple({ fx }, sampleUsd))}
              </>
            ) : (
              'Elige una cuenta destino para ver cuánto se abona.'
            )}
          </p>
        </div>

        <div className="switch-row">
          <div>
            <strong>Regla activa</strong>
            <p>Si la pausas, no aparecerá como opción rápida al registrar movimientos, pero se conserva.</p>
          </div>
          <Switch checked={active} onChange={setActive} label="Regla activa" />
        </div>

        <label className="field">
          <span className="field__label">Nota <em>(opcional)</em></span>
          <textarea
            className="field__input field__textarea"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej. Cobro de 3 % sobre recargas de tarjetas y billeteras."
            maxLength={160}
          />
        </label>

        {error && (
          <p className="form-error" role="alert">
            <TriangleAlert size={15} /> {error}
          </p>
        )}
      </form>
    </Sheet>
  );
}
