import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CircleX, FilterX, Plus, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/ui/Sheet';
import { EmptyState } from '../components/ui/EmptyState';
import { TxnRow } from '../components/TxnRow';
import { useStore } from '../store/useStore';
import { useUi } from '../store/useUi';
import {
  EMPTY_FILTERS,
  PERIOD_OPTIONS,
  activeSources,
  dayLabel,
  filterTxns,
  groupTxnsByDay,
  periodRange,
  txnUsd,
  type PeriodKey,
  type TxnFilters,
} from '../lib/finance';
import { fmtUsd } from '../lib/money';
import { cx } from '../lib/utils';
import type { TxnType } from '../lib/types';

const TYPE_CHIPS: { id: 'all' | TxnType; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'expense', label: 'Gastos' },
  { id: 'income', label: 'Ingresos' },
  { id: 'transfer', label: 'Transferir' },
  { id: 'fee', label: 'Comisiones' },
];

const SELECT_TYPES: { id: 'all' | TxnType; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'expense', label: 'Gasto' },
  { id: 'income', label: 'Ingreso' },
  { id: 'transfer', label: 'Transferencia' },
  { id: 'fee', label: 'Comisión' },
];

const PERIOD_IDS = new Set<string>([...PERIOD_OPTIONS.map((p) => p.id), 'custom']);
const TYPE_IDS = new Set<string>(['all', 'expense', 'income', 'transfer', 'fee']);

function validPeriod(v: string | null): PeriodKey | null {
  return v && PERIOD_IDS.has(v) ? (v as PeriodKey) : null;
}
function validType(v: string | null): 'all' | TxnType | null {
  return v && TYPE_IDS.has(v) ? (v as 'all' | TxnType) : null;
}

const PAGE_SIZE = 40;

export function Movements() {
  const [params, setParams] = useSearchParams();
  const categories = useStore((s) => s.categories);
  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const txns = useStore((s) => s.txns);
  const profiles = useStore((s) => s.profiles);
  const fx = useStore((s) => s.fx);
  const display = useStore((s) => s.settings.baseDisplay);
  const openTxnSheet = useUi((s) => s.openTxnSheet);
  const openTxnDetail = useUi((s) => s.openTxnDetail);

  const paramSource = params.get('source') ?? '';
  const paramType = params.get('tipo') ?? '';
  const paramPeriod = params.get('periodo') ?? '';
  const paramCategory = params.get('categoria') ?? '';

  const [filters, setFilters] = useState<TxnFilters>(() => {
    const type = validType(paramType);
    const period = validPeriod(paramPeriod);
    const source = paramSource;
    return {
      ...EMPTY_FILTERS,
      type: type ?? 'all',
      period: period ?? (source ? 'all' : 'month'),
      sourceId: source,
      categoryId: paramCategory,
    };
  });
  const [filterOpen, setFilterOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const prevParams = useRef({ source: paramSource, type: paramType, period: paramPeriod, category: paramCategory });
  useEffect(() => {
    const before = prevParams.current;
    if (
      before.source === paramSource &&
      before.type === paramType &&
      before.period === paramPeriod &&
      before.category === paramCategory
    ) {
      return;
    }
    setFilters((f) => {
      const next = { ...f };
      if (paramSource) {
        next.sourceId = paramSource;
        next.period = validPeriod(paramPeriod) ?? 'all';
      } else if (before.source) {
        next.sourceId = '';
      }
      const t = validType(paramType);
      if (t) next.type = t;
      else if (before.type) next.type = 'all';
      const p = validPeriod(paramPeriod);
      if (p) next.period = p;
      if (paramCategory) next.categoryId = paramCategory;
      else if (before.category) next.categoryId = '';
      return next;
    });
    prevParams.current = { source: paramSource, type: paramType, period: paramPeriod, category: paramCategory };
  }, [paramSource, paramType, paramPeriod, paramCategory]);

  useEffect(() => {
    setLimit(PAGE_SIZE);
  }, [filters]);

  const now = useMemo(() => new Date(), [txns.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const miniDb = useMemo(() => ({ accounts, cards, fx, txns, categories }), [accounts, cards, fx, txns, categories]);
  const sourceList = useMemo(() => activeSources({ accounts, cards }), [accounts, cards]);

  const filtered = useMemo(() => filterTxns(miniDb, filters, now), [miniDb, filters, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const visible = useMemo(() => filtered.slice(0, limit), [filtered, limit]);
  const groups = useMemo(() => groupTxnsByDay(miniDb, visible), [miniDb, visible]);

  const totals = useMemo(() => {
    let expense = 0;
    let income = 0;
    let fee = 0;
    for (const t of filtered) {
      if (t.type === 'transfer') continue;
      const v = txnUsd(miniDb, t);
      if (t.type === 'expense') expense += v;
      else if (t.type === 'income') income += v;
      else fee += v;
    }
    return { expense, income, fee };
  }, [filtered, miniDb]);

  const activeCount =
    (filters.type !== 'all' ? 1 : 0) +
    (filters.period !== 'month' ? 1 : 0) +
    (filters.sourceId ? 1 : 0) +
    (filters.categoryId ? 1 : 0) +
    (filters.profileId ? 1 : 0);

  const patch = (p: Partial<TxnFilters>) => setFilters((f) => ({ ...f, ...p }));

  const clearFilters = () => {
    setFilters({ ...EMPTY_FILTERS });
    if (paramSource || paramType || paramPeriod || paramCategory) setParams({}, { replace: true });
  };

  const removeSource = () => patch({ sourceId: '' });
  const removeCategory = () => patch({ categoryId: '' });
  const removeProfile = () => patch({ profileId: '' });

  const sourceFilter = filters.sourceId ? sourceList.find((s) => s.id === filters.sourceId) : undefined;
  const categoryFilter = filters.categoryId ? categories.find((c) => c.id === filters.categoryId) : undefined;
  const profileFilter = filters.profileId ? profiles.find((p) => p.id === filters.profileId) : undefined;
  const periodLabel = PERIOD_OPTIONS.find((p) => p.id === filters.period)?.label ?? 'Personalizado';
  const range = periodRange(filters.period, now, { from: filters.from, to: filters.to });

  const hasChips =
    Boolean(sourceFilter) || Boolean(categoryFilter) || Boolean(profileFilter) || filters.period !== 'month';

  const rangeLabel =
    filters.period === 'all'
      ? 'Todo el historial'
      : filters.period === 'month' || filters.period === 'lastMonth'
        ? periodLabel
        : `${new Intl.DateTimeFormat('es-VE', { day: '2-digit', month: 'short' }).format(range.from)} – ${new Intl.DateTimeFormat('es-VE', { day: '2-digit', month: 'short' }).format(range.to)}`;

  const expenseCats = categories.filter((c) => c.kind === 'expense');
  const incomeCats = categories.filter((c) => c.kind === 'income');
  const feeCats = categories.filter((c) => c.kind === 'fee');
  const chipTotal = filtered.length;

  return (
    <div className="screen movements-screen">
      <ScreenHeader
        eyebrow="Historial completo"
        title="Movimientos"
        subtitle="Busca, filtra y entiende cada gasto, ingreso, transferencia y comisión."
        action={
          <button type="button" className="btn btn--soft btn--sm" onClick={() => openTxnSheet({ type: 'expense' })}>
            <Plus size={15} /> Nuevo
          </button>
        }
      />

      <div className="mov-search">
        <Search size={18} className="mov-search__icon" />
        <input
          type="search"
          className="mov-search__input"
          placeholder="Buscar concepto, nota, cuenta o categoría…"
          value={filters.search}
          onChange={(e) => patch({ search: e.target.value })}
          aria-label="Buscar movimientos"
          autoComplete="off"
        />
        {filters.search && (
          <button type="button" className="mov-search__clear" onClick={() => patch({ search: '' })} aria-label="Limpiar búsqueda">
            <CircleX size={17} />
          </button>
        )}
      </div>

      <div className="chip-rail chip-rail--periods" role="tablist" aria-label="Período">
        {PERIOD_OPTIONS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={filters.period === p.id}
            className={cx('chip', filters.period === p.id && 'is-active')}
            onClick={() => patch({ period: p.id })}
          >
            {p.label}
          </button>
        ))}
        {filters.period === 'custom' && (
          <button type="button" role="tab" aria-selected className="chip is-active" onClick={() => setFilterOpen(true)}>
            Personalizado
          </button>
        )}
      </div>

      <div className="mov-toolbar">
        <div className="chip-rail mov-toolbar__types" role="tablist" aria-label="Tipo de movimiento">
          {TYPE_CHIPS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={filters.type === t.id}
              className={cx('chip chip--sm', filters.type === t.id && 'is-active')}
              onClick={() => patch({ type: t.id })}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={cx('filter-btn', activeCount > 0 && 'is-active')}
          onClick={() => setFilterOpen(true)}
          aria-label="Abrir filtros avanzados"
        >
          <SlidersHorizontal size={15} />
          Filtros
          {activeCount > 0 && <span className="filter-btn__count">{activeCount}</span>}
        </button>
      </div>

      {hasChips && (
        <div className="active-filters">
          {filters.period !== 'month' && (
            <span className="active-chip">
              {periodLabel}
              <button type="button" onClick={() => patch({ period: 'month', from: undefined, to: undefined })} aria-label="Quitar filtro de período">
                <X size={12} />
              </button>
            </span>
          )}
          {profileFilter && (
            <span className="active-chip">
              {profileFilter.name}
              <button type="button" onClick={removeProfile} aria-label="Quitar filtro de perfil">
                <X size={12} />
              </button>
            </span>
          )}
          {sourceFilter && (
            <span className="active-chip">
              {sourceFilter.name}
              <button type="button" onClick={removeSource} aria-label="Quitar filtro de cuenta">
                <X size={12} />
              </button>
            </span>
          )}
          {categoryFilter && (
            <span className="active-chip">
              {categoryFilter.name}
              <button type="button" onClick={removeCategory} aria-label="Quitar filtro de categoría">
                <X size={12} />
              </button>
            </span>
          )}
          {filters.type !== 'all' && (
            <span className="active-chip">
              {TYPE_CHIPS.find((t) => t.id === filters.type)?.label}
              <button type="button" onClick={() => patch({ type: 'all' })} aria-label="Quitar filtro de tipo">
                <X size={12} />
              </button>
            </span>
          )}
          {activeCount > 0 && (
            <button type="button" className="active-filters__clear" onClick={clearFilters}>
              <FilterX size={13} /> Limpiar
            </button>
          )}
        </div>
      )}

      <div className="card mov-summary">
        <div className="mov-summary__main">
          <div>
            <span className="mov-summary__label">Movimientos</span>
            <strong className="mov-summary__count">{chipTotal}</strong>
            <small className="mov-summary__range">{rangeLabel}</small>
          </div>
          <div>
            <span className="mov-summary__label">Gastos</span>
            <strong className="is-expense">{fmtUsd(totals.expense, display, fx, { decimals: 0 })}</strong>
          </div>
          <div>
            <span className="mov-summary__label">Ingresos</span>
            <strong className="is-income">{fmtUsd(totals.income, display, fx, { decimals: 0 })}</strong>
          </div>
        </div>
        {totals.fee > 0 && (
          <p className="mov-summary__foot">
            <Sparkles size={12} /> Comisiones cobradas en el período: <strong>{fmtUsd(totals.fee, display, fx)}</strong>
          </p>
        )}
      </div>

      {groups.length > 0 ? (
        <>
          {groups.map((g) => (
            <section key={g.key} className="day-group">
              <div className="day-head">
                <span className="day-head__label">{dayLabel(g.date, now)}</span>
                {Math.abs(g.flowUsd) > 0.004 && (
                  <span className={cx('day-head__flow', g.flowUsd > 0 ? 'is-income' : 'is-expense')}>
                    {g.flowUsd > 0 ? '+' : '−'}
                    {fmtUsd(Math.abs(g.flowUsd), display, fx)}
                  </span>
                )}
              </div>
              <div className="card txn-card">
                {g.items.map((t, i) => (
                  <TxnRow key={t.id} txn={t} index={i} onClick={() => openTxnDetail(t.id)} />
                ))}
              </div>
            </section>
          ))}

          {filtered.length > limit && (
            <motion.button
              type="button"
              className="btn btn--soft btn--full load-more"
              onClick={() => setLimit((l) => l + PAGE_SIZE)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              Ver más movimientos <span>{filtered.length - limit}</span>
            </motion.button>
          )}
        </>
      ) : (
        <div className="card">
          <EmptyState
            icon={<Search size={22} />}
            title={filters.search ? 'Sin resultados para tu búsqueda' : 'No hay movimientos con estos filtros'}
            text={
              filters.search
                ? `No encontramos movimientos que coincidan con «${filters.search}». Prueba con otro concepto, cuenta o monto.`
                : 'Cambia el período, el tipo o los filtros, o registra un nuevo movimiento.'
            }
            action={
              <div className="empty__actions-row">
                {activeCount > 0 && (
                  <button type="button" className="btn btn--soft" onClick={clearFilters}>
                    <FilterX size={16} /> Limpiar filtros
                  </button>
                )}
                <button type="button" className="btn btn--primary" onClick={() => openTxnSheet({ type: 'expense' })}>
                  <Plus size={16} /> Registrar movimiento
                </button>
              </div>
            }
          />
        </div>
      )}

      <p className="screen-footnote">
        <Sparkles size={12} /> Toca cualquier movimiento para ver su detalle, editarlo o eliminar su comisión vinculada.
      </p>

      <Sheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filtrar movimientos"
        subtitle="Combina perfil, cuenta, categoría, tipo y período."
        footer={
          <div className="sheet-actions">
            <button type="button" className="btn btn--ghost" onClick={clearFilters}>
              <FilterX size={16} /> Limpiar
            </button>
            <button type="button" className="btn btn--primary btn--grow" onClick={() => setFilterOpen(false)}>
              Ver {filtered.length} {filtered.length === 1 ? 'resultado' : 'resultados'}
            </button>
          </div>
        }
      >
        <div className="form filter-sheet">
          <div className="field">
            <span className="field__label">Tipo de movimiento</span>
            <div className="select-wrap">
              <select
                className="field__select"
                aria-label="Tipo de movimiento"
                value={filters.type}
                onChange={(e) => patch({ type: e.target.value as TxnFilters['type'] })}
              >
                {SELECT_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid">
            <label className="field">
              <span className="field__label">Período</span>
              <div className="select-wrap">
                <select
                  className="field__select"
                  value={filters.period}
                  onChange={(e) => patch({ period: e.target.value as PeriodKey })}
                >
                  {PERIOD_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                  <option value="custom">Personalizado…</option>
                </select>
              </div>
            </label>
            <label className="field">
              <span className="field__label">Perfil</span>
              <div className="select-wrap">
                <select className="field__select" value={filters.profileId} onChange={(e) => patch({ profileId: e.target.value })}>
                  <option value="">Todos los perfiles</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            </label>
          </div>

          {filters.period === 'custom' && (
            <div className="form-grid">
              <label className="field">
                <span className="field__label">Desde</span>
                <input
                  type="date"
                  className="field__input"
                  value={filters.from ?? ''}
                  max={filters.to || '2099-12-31'}
                  onChange={(e) => patch({ from: e.target.value || undefined })}
                />
              </label>
              <label className="field">
                <span className="field__label">Hasta</span>
                <input
                  type="date"
                  className="field__input"
                  value={filters.to ?? ''}
                  min={filters.from || undefined}
                  max="2099-12-31"
                  onChange={(e) => patch({ to: e.target.value || undefined })}
                />
              </label>
            </div>
          )}

          <label className="field">
            <span className="field__label">Cuenta o tarjeta</span>
            <div className="select-wrap">
              <select className="field__select" value={filters.sourceId} onChange={(e) => patch({ sourceId: e.target.value })}>
                <option value="">Todas las cuentas y tarjetas</option>
                {profiles.map((p) => {
                  const items = sourceList.filter((s) => s.profileId === p.id);
                  if (!items.length) return null;
                  return (
                    <optgroup key={p.id} label={p.name}>
                      {items.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </div>
          </label>

          <label className="field">
            <span className="field__label">Categoría</span>
            <div className="select-wrap">
              <select className="field__select" value={filters.categoryId} onChange={(e) => patch({ categoryId: e.target.value })}>
                <option value="">Todas las categorías</option>
                <optgroup label="Gastos">
                  {expenseCats.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </optgroup>
                <optgroup label="Ingresos">
                  {incomeCats.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </optgroup>
                {feeCats.length > 0 && (
                  <optgroup label="Comisiones">
                    {feeCats.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          </label>

          <p className="filter-sheet__hint">
            Los filtros se aplican al instante. Los montos se convierten a la vista activa ({display === 'USD' ? 'USD' : display === 'BCV' ? 'Bs BCV' : 'Bs Binance'}).
          </p>
        </div>
      </Sheet>
    </div>
  );
}
