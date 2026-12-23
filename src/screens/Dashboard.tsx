import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  CreditCard,
  HandCoins,
  LayoutGrid,
  Pencil,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
  Wallet,
  Wand2,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import { useUi } from '../store/useUi';
import {
  activeSources,
  budgetStatuses,
  creditDebtUsd,
  endOfMonth,
  formatFullDate,
  insights,
  netWorthSeries,
  profileSummaries,
  profileTotalUsd,
  sourceBalance,
  sourceById,
  startOfMonth,
  summarize,
  totalUsd,
  txnSignedUsd,
} from '../lib/finance';
import { compactNumber, fmtUsd, num, round2 } from '../lib/money';
import { cx } from '../lib/utils';
import { DISPLAY_OPTIONS } from '../lib/money';
import { Avatar } from '../components/ui/Avatar';
import { Segmented } from '../components/ui/Segmented';
import { EmptyState } from '../components/ui/EmptyState';
import { RatesStrip } from '../components/RatesStrip';
import { CardFace } from '../components/CardFace';
import { TxnRow } from '../components/TxnRow';
import { BudgetSheet } from '../components/BudgetSheet';
import { NetWorthArea, Sparkline } from '../components/charts/NetWorthArea';
import { Donut } from '../components/charts/Donut';
import { RichBlock } from '../components/RichText';
import { CategoryBadge } from '../components/CategoryBadge';
import type { DisplayRate, TxnType } from '../lib/types';

const QUICK_ACTIONS: { type: TxnType; label: string; hint: string; icon: typeof ArrowUpRight; tone: string }[] = [
  { type: 'expense', label: 'Gasto', hint: 'Registra una salida', icon: ArrowUpRight, tone: 'coral' },
  { type: 'income', label: 'Ingreso', hint: 'Suma dinero', icon: ArrowDownLeft, tone: 'emerald' },
  { type: 'transfer', label: 'Transferir', hint: 'Mueve entre cuentas', icon: ArrowLeftRight, tone: 'blue' },
  { type: 'fee', label: 'Comisión', hint: 'Cobra una comisión', icon: HandCoins, tone: 'gold' },
];

function greetingFor(hour: number): string {
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export function Dashboard() {
  const navigate = useNavigate();
  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const txns = useStore((s) => s.txns);
  const categories = useStore((s) => s.categories);
  const profiles = useStore((s) => s.profiles);
  const budgets = useStore((s) => s.budgets);
  const feeRules = useStore((s) => s.feeRules);
  const fx = useStore((s) => s.fx);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);

  const openTxnSheet = useUi((s) => s.openTxnSheet);
  const openTxnDetail = useUi((s) => s.openTxnDetail);
  const setMenuOpen = useUi((s) => s.setMenuOpen);
  const setFxSheetOpen = useUi((s) => s.setFxSheetOpen);

  const [showEvo, setShowEvo] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  // Atajos de la PWA (manifest): ./#/?nuevo=gasto abre el formulario correspondiente.
  useEffect(() => {
    const action = searchParams.get('nuevo');
    if (!action) return;
    const types: Record<string, TxnType> = { gasto: 'expense', ingreso: 'income', transferencia: 'transfer', comision: 'fee' };
    if (types[action]) openTxnSheet({ type: types[action] });
    const next = new URLSearchParams(searchParams);
    next.delete('nuevo');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, openTxnSheet]);

  const now = useMemo(() => new Date(), [txns.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const db = useMemo(
    () => ({ accounts, cards, txns, categories, profiles, budgets, feeRules, fx, settings }),
    [accounts, cards, txns, categories, profiles, budgets, feeRules, fx, settings],
  );
  const miniDb = useMemo(() => ({ accounts, cards, fx, txns }), [accounts, cards, fx, txns]);

  const display = settings.baseDisplay;
  const total = totalUsd(miniDb);
  const debt = creditDebtUsd(miniDb);
  const liquid = round2(total + debt);
  const monthSummary = useMemo(() => summarize(miniDb, startOfMonth(now), endOfMonth(now)), [miniDb, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const series = useMemo(() => netWorthSeries(miniDb, 6, now), [miniDb, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const spark = series.slice(-3);
  const lastFlow = series.length >= 2 ? round2(series[series.length - 1].valueUsd - series[series.length - 2].valueUsd) : 0;
  const statuses = useMemo(() => budgetStatuses(db, now), [db, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const profileTotals = useMemo(() => profileSummaries(db), [db]);
  const tips = useMemo(() => insights(db, now), [db, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const recent = useMemo(
    () => [...txns].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 5),
    [txns],
  );
  const activeCards = cards.filter((c) => !c.archived);
  const me = profiles[0];
  const firstName = settings.userName?.trim() || me?.name || 'hola';
  const monthName = new Intl.DateTimeFormat('es-VE', { month: 'long' }).format(now);
  const monthCap = monthName.charAt(0).toUpperCase() + monthName.slice(1);

  const heroAlt =
    display === 'USD'
      ? `${fmtUsd(total, 'BCV', fx)} al BCV · ${fmtUsd(total, 'BINANCE', fx)} en Binance`
      : display === 'BCV'
        ? `${fmtUsd(total, 'USD', fx)} USD · ${fmtUsd(total, 'BINANCE', fx)} en Binance`
        : `${fmtUsd(total, 'USD', fx)} USD · ${fmtUsd(total, 'BCV', fx)} al BCV`;

  const flowSign = lastFlow > 0 ? '+' : lastFlow < 0 ? '−' : '';
  const flowTone = lastFlow > 0 ? 'up' : lastFlow < 0 ? 'down' : 'flat';

  const donutSlices = useMemo(() => {
    const sorted = monthSummary.byCategory;
    const top = sorted.slice(0, 5);
    const rest = sorted.slice(5).reduce((s, c) => s + c.usd, 0);
    const slices = top.map((c) => {
      const cat = categories.find((x) => x.id === c.categoryId);
      return { id: c.categoryId, label: cat?.name ?? 'Otros', value: c.usd, color: cat?.color ?? '#A8A296', count: c.count };
    });
    if (rest > 0.005) slices.push({ id: 'otros', label: 'Otros', value: round2(rest), color: '#A8A296', count: 0 });
    return slices;
  }, [monthSummary, categories]);

  const displayOptions = DISPLAY_OPTIONS.map((o) => ({ id: o.id, label: o.label }));

  return (
    <div className="screen dash">
      <header className="dash-head">
        <div className="dash-head__id">
          {me ? <Avatar profile={me} size={46} ring /> : <span className="dash-head__logo"><Sparkles size={20} /></span>}
          <div>
            <p className="eyebrow">{formatFullDate(now)}</p>
            <h1 className={cx('dash-head__title', `${greetingFor(now.getHours())}, ${firstName}`.length > 20 && 'dash-head__title--long')}>
              {greetingFor(now.getHours())}, {firstName}
            </h1>
          </div>
        </div>
        <div className="dash-head__actions">
          <button type="button" className="icon-btn" onClick={() => navigate('/movimientos')} aria-label="Buscar movimientos">
            <Search size={19} />
          </button>
          <button type="button" className="icon-btn icon-btn--menu" onClick={() => setMenuOpen(true)} aria-label="Abrir panel Áureo">
            <LayoutGrid size={19} />
            <span className="icon-btn__dot" />
          </button>
        </div>
      </header>

      <div className="display-bar">
        <span className="display-bar__label">
          <ArrowLeftRight size={14} /> Ver montos en
        </span>
        <Segmented
          options={displayOptions}
          value={display}
          onChange={(v) => setSettings({ baseDisplay: v as DisplayRate })}
          ariaLabel="Moneda de visualización"
          size="sm"
          className="display-bar__seg"
        />
      </div>

      <RatesStrip onOpen={() => setFxSheetOpen(true)} />

      <motion.section
        className="hero-card"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        <span className="hero-card__glow" aria-hidden="true" />
        <span className="hero-card__ring hero-card__ring--a" aria-hidden="true" />
        <span className="hero-card__ring hero-card__ring--b" aria-hidden="true" />
        <div className="hero-card__top">
          <span className="hero-card__label">Patrimonio total</span>
          <span className="hero-card__pill">
            <i className="hero-card__pill-dot" /> {display === 'USD' ? 'En dólares' : display === 'BCV' ? 'En Bs BCV' : 'En Bs Binance'}
          </span>
        </div>
        <div className="hero-card__main">
          <h2 className="hero-card__value">{fmtUsd(total, display, fx)}</h2>
          {series.length > 1 && <Sparkline points={spark} display={display} fx={fx} />}
        </div>
        <p className="hero-card__alt">{heroAlt}</p>

        <div className="hero-card__delta">
          <span className={`delta-chip delta-chip--${flowTone}`}>
            {lastFlow > 0 ? <TrendingUp size={14} /> : lastFlow < 0 ? <ArrowDownLeft size={14} /> : <ArrowLeftRight size={14} />}
            {flowSign}{fmtUsd(Math.abs(lastFlow), display, fx)}
          </span>
          <span className="hero-card__delta-label">flujo neto de {monthName}</span>
        </div>

        <div className="hero-card__stats">
          <div className="hero-stat">
            <span className="hero-stat__icon"><Wallet size={15} /></span>
            <div>
              <span className="hero-stat__label">Disponible sin crédito</span>
              <strong className="hero-stat__value">{fmtUsd(liquid, display, fx)}</strong>
            </div>
          </div>
          <div className="hero-stat">
            <span className="hero-stat__icon hero-stat__icon--debt"><CreditCard size={15} /></span>
            <div>
              <span className="hero-stat__label">Deuda en tarjetas</span>
              <strong className="hero-stat__value">{fmtUsd(debt, display, fx)}</strong>
            </div>
          </div>
        </div>

        {txns.length > 0 && (
          <button type="button" className="hero-card__more" onClick={() => setShowEvo((v) => !v)} aria-expanded={showEvo}>
            <span>{showEvo ? 'Ocultar evolución' : 'Ver evolución de 6 meses'}</span>
            <ChevronDown size={16} className={cx('hero-card__chev', showEvo && 'is-open')} />
          </button>
        )}
      </motion.section>

      {showEvo && txns.length > 0 && (
        <motion.section
          className="card evo-card"
          initial={{ opacity: 0, height: 0, marginTop: 0 }}
          animate={{ opacity: 1, height: 'auto', marginTop: 12 }}
        >
          <div className="card__head">
            <div>
              <p className="eyebrow">Últimos 6 meses</p>
              <h3 className="card__title">Evolución del patrimonio</h3>
            </div>
          </div>
          <NetWorthArea points={series} display={display} fx={fx} />
        </motion.section>
      )}

      {/* Perfiles */}
      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Personas y negocios</p>
            <h2 className="section-title">Perfiles</h2>
          </div>
          <button type="button" className="link-btn" onClick={() => navigate('/cuentas?nuevoPerfil=1')}>
            <Plus size={15} /> Nuevo perfil
          </button>
        </div>
        <div className="profile-rail">
          {profiles.map((p) => {
            const sum = profileTotals.find((x) => x.profileId === p.id);
            return (
              <button
                key={p.id}
                type="button"
                className="profile-card"
                style={{ ['--p-color' as string]: p.color }}
                onClick={() => navigate(`/cuentas?perfil=${p.id}`)}
              >
                <span className="profile-card__top">
                  <Avatar profile={p} size={38} />
                  <span className="profile-card__meta">
                    <strong>{p.name}</strong>
                    <small>{p.relation || `${sum?.accountsCount ?? 0} cuentas · ${sum?.cardsCount ?? 0} tarjetas`}</small>
                  </span>
                  <ChevronRight size={16} className="profile-card__chev" />
                </span>
                <span className="profile-card__label">Saldo consolidado</span>
                <span className="profile-card__value">{fmtUsd(profileTotalUsd(miniDb, p.id), display, fx)}</span>
                <span className="profile-card__foot">
                  <span>{sum?.accountsCount ?? 0} {(sum?.accountsCount ?? 0) === 1 ? 'cuenta' : 'cuentas'}</span>
                  <i /> <span>{sum?.cardsCount ?? 0} {(sum?.cardsCount ?? 0) === 1 ? 'tarjeta' : 'tarjetas'}</span>
                </span>
              </button>
            );
          })}
          <button type="button" className="profile-card profile-card--add" onClick={() => navigate('/cuentas?nuevoPerfil=1')}>
            <span className="profile-card__add-icon"><Plus size={20} /></span>
            <strong>Nuevo perfil</strong>
            <small>Separa tu dinero por persona o negocio</small>
          </button>
        </div>
      </section>

      {/* Acciones rápidas */}
      <section className="quick-grid" aria-label="Acciones rápidas">
        {QUICK_ACTIONS.map((a) => {
          const Icon = a.icon;
          return (
            <button key={a.type} type="button" className={`quick-action quick-action--${a.tone}`} onClick={() => openTxnSheet({ type: a.type })}>
              <span className="quick-action__icon"><Icon size={19} /></span>
              <span className="quick-action__label">{a.label}</span>
              <span className="quick-action__hint">{a.hint}</span>
            </button>
          );
        })}
      </section>

      {/* Ritmo del mes y presupuestos */}
      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Presupuestos</p>
            <h2 className="section-title">Ritmo de {monthName}</h2>
          </div>
          <button type="button" className="link-btn" onClick={() => setBudgetOpen(true)}>
            <Pencil size={14} /> Editar
          </button>
        </div>
        <div className="card rhythm-card">
          <div className="rhythm-stats">
            <div className="rhythm-stat">
              <span className="rhythm-stat__label"><i className="dot dot--income" /> Ingresos</span>
              <strong className="rhythm-stat__value is-income">{fmtUsd(monthSummary.incomeUsd, display, fx)}</strong>
              <small>{monthSummary.incomeCount} movimientos</small>
            </div>
            <div className="rhythm-stat">
              <span className="rhythm-stat__label"><i className="dot dot--expense" /> Gastos</span>
              <strong className="rhythm-stat__value is-expense">{fmtUsd(monthSummary.expenseUsd, display, fx)}</strong>
              <small>{monthSummary.expenseCount} movimientos</small>
            </div>
            <div className="rhythm-stat">
              <span className="rhythm-stat__label"><i className="dot dot--fee" /> Comisiones</span>
              <strong className="rhythm-stat__value is-fee">{fmtUsd(monthSummary.feesUsd, display, fx)}</strong>
              <small>{monthSummary.feeCount} cobros</small>
            </div>
          </div>

          {statuses.length > 0 ? (
            <div className="budget-list">
              {statuses.slice(0, 4).map((b) => {
                const pctNum = Math.round(b.progress * 100);
                const over = b.progress > 1;
                return (
                  <div key={b.budget.id} className="budget-row">
                    <div className="budget-row__head">
                      <span className="budget-row__name">
                        <CategoryBadge category={b.category} size={24} iconSize={13} />
                        {b.category.name}
                      </span>
                      <span className={cx('budget-row__pct', over && 'is-over')}>{pctNum} %</span>
                    </div>
                    <div className="progress">
                      <span
                        className="progress__fill"
                        style={{ width: `${Math.min(100, Math.max(2, pctNum))}%`, background: over ? 'var(--coral)' : b.category.color }}
                      />
                    </div>
                    <div className="budget-row__foot">
                      <span>{fmtUsd(b.spentUsd, display, fx)} de {fmtUsd(b.limitUsd, display, fx)}</span>
                      <span className={over ? 'is-over' : ''}>
                        {b.remainingUsd >= 0 ? `Quedan ${fmtUsd(b.remainingUsd, display, fx)}` : `Excedido ${fmtUsd(-b.remainingUsd, display, fx)}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="rhythm-empty">
              Aún no defines presupuestos. Crea límites por categoría para saber cuánto te queda a fin de mes.
            </p>
          )}

          <button type="button" className="btn btn--soft btn--full rhythm-card__cta" onClick={() => setBudgetOpen(true)}>
            {statuses.length > 0 ? 'Administrar presupuestos' : 'Crear mis presupuestos'} <ChevronRight size={16} />
          </button>
        </div>
      </section>

      {/* Tarjetas */}
      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Débito, crédito y prepago</p>
            <h2 className="section-title">Tus tarjetas</h2>
          </div>
          <button type="button" className="link-btn" onClick={() => navigate('/tarjetas')}>
            Ver tarjetas <ChevronRight size={15} />
          </button>
        </div>
        {activeCards.length > 0 ? (
          <div className="card-rail">
            {activeCards.map((c) => {
              const owner = profiles.find((p) => p.id === c.profileId);
              const bal = sourceBalance(c, txns);
              return (
                <div key={c.id} className="card-rail__item">
                  <CardFace card={c} profile={owner} size="md" onClick={() => navigate(`/tarjetas?tarjeta=${c.id}`)} />
                  <div className="card-rail__caption">
                    <span className="card-rail__owner" style={{ color: owner?.color }}>{owner?.name ?? 'Sin perfil'}</span>
                    <strong className={bal < 0 ? 'is-debt' : ''}>{fmtUsd(bal * (c.currency === 'USD' ? 1 : c.currency === 'VES' ? 1 / (fx.valuation === 'binance' ? fx.binance.usd : fx.bcv.usd) : fx.eurUsd), display, fx)}</strong>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <button type="button" className="add-card-rail" onClick={() => navigate('/tarjetas?nueva=1')}>
            <span className="add-card-rail__icon"><CreditCard size={22} /></span>
            <span>
              <strong>Agrega tu primera tarjeta</strong>
              <small>Binance Card, VNL, Zinli, crédito o cualquier otra.</small>
            </span>
            <Plus size={18} />
          </button>
        )}
      </section>

      {/* Dónde se fue el dinero */}
      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">{monthCap} {now.getFullYear()}</p>
            <h2 className="section-title">¿En qué se fue el dinero?</h2>
          </div>
        </div>
        <div className="card donut-card">
          {donutSlices.length > 0 ? (
            <div className="donut-card__body">
              <Donut
                slices={donutSlices}
                size={150}
                thickness={15}
                centerTop="Gastos"
                centerBottom={fmtUsd(monthSummary.expenseUsd, display, fx, { decimals: 0 })}
              />
              <div className="donut-legend">
                {donutSlices.map((s) => {
                  const pct = monthSummary.expenseUsd > 0 ? (s.value / monthSummary.expenseUsd) * 100 : 0;
                  return (
                    <button key={s.id} type="button" className="donut-legend__row" onClick={() => navigate('/movimientos')}>
                      <span className="donut-legend__dot" style={{ background: s.color }} />
                      <span className="donut-legend__name">{s.label}</span>
                      <span className="donut-legend__pct">{num(pct, 0)} %</span>
                      <span className="donut-legend__val">{fmtUsd(s.value, display, fx, { decimals: 0 })}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <EmptyState
              compact
              icon={<Wand2 size={22} />}
              title="Sin gastos este mes"
              text="Cuando registres gastos verás aquí el reparto por categoría."
            />
          )}
          <button type="button" className="card-link" onClick={() => navigate('/movimientos')}>
            Ver movimientos del mes <ChevronRight size={15} />
          </button>
        </div>
      </section>

      {/* Insights */}
      {tips.length > 0 && (
        <section className="section">
          <div className="section-head">
            <div>
              <p className="eyebrow">Lectura rápida</p>
              <h2 className="section-title">Insights para ti</h2>
            </div>
          </div>
          <div className="insight-list">
            {tips.slice(0, 4).map((tip, i) => {
              const Icon = tip.icon === 'spark' ? Sparkles : tip.icon === 'trend' ? TrendingUp : AlertTriangle;
              return (
                <motion.div
                  key={i}
                  className={`insight insight--${tip.tone}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                >
                  <span className="insight__icon"><Icon size={16} /></span>
                  <RichBlock text={tip.text} className="insight__text" />
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* Últimos movimientos */}
      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Actividad reciente</p>
            <h2 className="section-title">Últimos movimientos</h2>
          </div>
          <button type="button" className="link-btn" onClick={() => navigate('/movimientos')}>
            Ver todos <ChevronRight size={15} />
          </button>
        </div>
        {recent.length > 0 ? (
          <div className="card txn-card">
            {recent.map((t, i) => (
              <TxnRow key={t.id} txn={t} index={i} onClick={() => openTxnDetail(t.id)} />
            ))}
          </div>
        ) : (
          <div className="card">
            <EmptyState
              icon={<Sparkles size={22} />}
              title="Tu historial empieza aquí"
              text="Registra tu primer gasto o ingreso y Áureo calculará tus saldos, presupuestos e insights."
              action={
                <button type="button" className="btn btn--primary" onClick={() => openTxnSheet({ type: 'expense' })}>
                  <Plus size={17} /> Registrar movimiento
                </button>
              }
            />
          </div>
        )}
      </section>

      <p className="screen-footnote">
        <Sparkles size={12} /> Áureo by 4R3S · {activeSources(miniDb).length} fuentes activas · {txns.length} movimientos
      </p>

      <BudgetSheet open={budgetOpen} onClose={() => setBudgetOpen(false)} />
    </div>
  );
}
