import { useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  ChevronRight,
  CreditCard,
  LayoutGrid,
  Plus,
  Search,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import { useUi } from '../store/useUi';
import {
  creditDebtUsd,
  formatFullDate,
  primarySource,
  sourceBalance,
  totalUsd,
} from '../lib/finance';
import { fmtUsd } from '../lib/money';
import { DISPLAY_OPTIONS } from '../lib/money';
import { Avatar } from '../components/ui/Avatar';
import { Segmented } from '../components/ui/Segmented';
import { EmptyState } from '../components/ui/EmptyState';
import { RatesStrip } from '../components/RatesStrip';
import { CardFace } from '../components/CardFace';
import { TxnRow } from '../components/TxnRow';
import type { DisplayRate, TxnType } from '../lib/types';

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
  const profiles = useStore((s) => s.profiles);
  const fx = useStore((s) => s.fx);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);

  const openTxnSheet = useUi((s) => s.openTxnSheet);
  const openTxnDetail = useUi((s) => s.openTxnDetail);
  const setMenuOpen = useUi((s) => s.setMenuOpen);
  const setFxSheetOpen = useUi((s) => s.setFxSheetOpen);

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

  const now = useMemo(() => new Date(), []);
  const miniDb = useMemo(() => ({ accounts, cards, fx, txns }), [accounts, cards, fx, txns]);
  const display = settings.baseDisplay;
  const total = totalUsd(miniDb);
  const debt = creditDebtUsd(miniDb);
  const available = Math.round((total + debt) * 100) / 100;

  const recent = useMemo(
    () => [...txns].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 4),
    [txns],
  );
  const activeCards = cards.filter((c) => !c.archived).slice(0, 2);
  const me = profiles[0];
  const firstName = (settings.userName?.trim() || me?.name || 'hola').split(/\s+/)[0];
  const greeting = greetingFor(now.getHours());

  const displayOptions = DISPLAY_OPTIONS.map((o) => ({ id: o.id, label: o.label }));

  return (
    <div className="screen dash dash--calm">
      <header className="dash-head dash-head--calm">
        <div className="dash-head__id">
          {me ? <Avatar profile={me} size={42} ring /> : <span className="dash-head__logo"><Sparkles size={18} /></span>}
          <div className="dash-head__copy">
            <p className="eyebrow">{formatFullDate(now)}</p>
            <h1 className="dash-head__title dash-head__title--calm" title={`${greeting}, ${firstName}`}>
              <span className="dash-head__greet">{greeting},</span>{' '}
              <span className="dash-head__name">{firstName}</span>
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

      <motion.section
        className="home-balance"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="home-balance__top">
          <div>
            <p className="home-balance__label">Patrimonio total</p>
            <h2 className="home-balance__value">{fmtUsd(total, display, fx)}</h2>
            <p className="home-balance__alt">
              Disponible sin crédito: <strong>{fmtUsd(available, display, fx)}</strong>
            </p>
          </div>
          <button type="button" className="home-balance__fx" onClick={() => setFxSheetOpen(true)} aria-label="Ver tasas">
            <ArrowLeftRight size={15} />
          </button>
        </div>
        <div className="home-balance__seg">
          <Segmented
            options={displayOptions}
            value={display}
            onChange={(v) => setSettings({ baseDisplay: v as DisplayRate })}
            ariaLabel="Moneda de visualización"
            size="sm"
          />
        </div>
        <div className="home-balance__rates">
          <RatesStrip onOpen={() => setFxSheetOpen(true)} />
        </div>
      </motion.section>

      <section className="section home-essentials" aria-label="Accesos principales">
        <div className="section-head">
          <div>
            <p className="eyebrow">Lo esencial</p>
            <h2 className="section-title">Tu espacio, en calma</h2>
          </div>
        </div>
        <div className="home-actions">
          <button type="button" className="home-action" onClick={() => navigate('/movimientos')}>
            <span className="home-action__icon home-action__icon--emerald"><Wallet size={20} /></span>
            <span className="home-action__text">
              <strong>Movimientos</strong>
              <small>Revisa y registra tu dinero</small>
            </span>
            <ChevronRight size={17} className="home-action__chev" />
          </button>
          <button type="button" className="home-action" onClick={() => navigate('/tarjetas')}>
            <span className="home-action__icon home-action__icon--blue"><CreditCard size={20} /></span>
            <span className="home-action__text">
              <strong>Tarjetas</strong>
              <small>Saldo, deuda y límites</small>
            </span>
            <ChevronRight size={17} className="home-action__chev" />
          </button>
          <button type="button" className="home-action" onClick={() => navigate('/asistente')}>
            <span className="home-action__icon home-action__icon--gold"><Sparkles size={20} /></span>
            <span className="home-action__text">
              <strong>Asistente</strong>
              <small>Pregúntale a Áureo</small>
            </span>
            <ChevronRight size={17} className="home-action__chev" />
          </button>
        </div>
      </section>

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
              compact
              icon={<Sparkles size={22} />}
              title="Tu historial empieza aquí"
              text="Registra tu primer movimiento y Áureo lo organizará por ti."
              action={
                <button type="button" className="btn btn--primary btn--sm" onClick={() => openTxnSheet({ type: 'expense' })}>
                  <Plus size={16} /> Registrar
                </button>
              }
            />
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Tarjetas</p>
            <h2 className="section-title">A mano</h2>
          </div>
          <button type="button" className="link-btn" onClick={() => navigate('/tarjetas')}>
            Ver tarjetas <ChevronRight size={15} />
          </button>
        </div>
        {activeCards.length > 0 ? (
          <div className="home-cards">
            {activeCards.map((c) => {
              const owner = profiles.find((p) => p.id === c.profileId);
              const bal = sourceBalance(c, txns);
              return (
                <div key={c.id} className="home-cards__item">
                  <CardFace card={c} profile={owner} size="sm" onClick={() => navigate(`/tarjetas?tarjeta=${c.id}`)} />
                  <div className="card-rail__caption">
                    <span className="card-rail__owner" style={{ color: owner?.color }}>{owner?.name ?? 'Sin perfil'}</span>
                    <strong className={bal < 0 ? 'is-debt' : ''}>{fmtUsd(sourceBalance(c, txns) * (c.currency === 'USD' ? 1 : c.currency === 'VES' ? 1 / (fx.valuation === 'binance' ? fx.binance.usd : fx.bcv.usd) : fx.eurUsd), display, fx)}</strong>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <button type="button" className="add-card-rail" onClick={() => navigate('/tarjetas?nueva=1')}>
            <span className="add-card-rail__icon"><CreditCard size={22} /></span>
            <span>
              <strong>Agrega una tarjeta</strong>
              <small>Débito, crédito o prepago.</small>
            </span>
            <Plus size={18} />
          </button>
        )}
      </section>

      <p className="screen-footnote">
        <Sparkles size={12} /> Áureo by 4R3S
      </p>
    </div>
  );
}
