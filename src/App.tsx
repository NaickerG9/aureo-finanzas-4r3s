import { useEffect } from 'react';
import {
  HashRouter,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  CreditCard,
  HandCoins,
  House,
  LayoutDashboard,
  Plus,
  Settings2,
  Sparkles,
  Store,
  UsersRound,
  Wallet,
} from 'lucide-react';
import { useStore } from './store/useStore';
import { useUi } from './store/useUi';
import { useRates, ratesNeedRefresh } from './hooks/useRates';
import { cx } from './lib/utils';
import { BrandMark } from './components/illustrations/Illustrations';
import { AppMenu } from './components/AppMenu';
import { RatesSheet } from './components/RatesSheet';
import { TxnDetailSheet } from './components/TxnDetailSheet';
import { TxnForm } from './components/TxnForm';
import { ToastHost } from './components/ui/ToastHost';
import { UpdateBanner } from './components/UpdateBanner';
import { Onboarding } from './screens/Onboarding';
import { Dashboard } from './screens/Dashboard';
import { Accounts } from './screens/Accounts';
import { Cards } from './screens/Cards';
import { Movements } from './screens/Movements';
import { Comisiones } from './screens/Comisiones';
import { Ares } from './screens/Ares';
import { Assistant } from './screens/Assistant';
import { Ajustes } from './screens/Ajustes';

/* ───────────────────────────── Tema ───────────────────────────── */

function useThemeEffect() {
  const theme = useStore((s) => s.settings.theme);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved = theme === 'auto' ? (media.matches ? 'dark' : 'light') : theme;
      root.dataset.theme = resolved;
      root.style.colorScheme = resolved;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0E1411' : '#F3EEE5');
    };
    apply();
    if (theme === 'auto') {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
    return undefined;
  }, [theme]);
}

/** Actualiza tasas al abrir la app si están viejas o son de respaldo, y al recuperar conexión. */
function RatesAutoRefresh() {
  const { refresh } = useRates();

  useEffect(() => {
    if (ratesNeedRefresh(useStore.getState().fx)) {
      void refresh({ silent: true });
    }
    const onOnline = () => {
      if (ratesNeedRefresh(useStore.getState().fx)) void refresh({ silent: true });
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [refresh]);

  return null;
}

/* ───────────────────────────── Navegación ───────────────────────────── */

const ASIDE_LINKS = [
  { to: '/', label: 'Inicio', icon: House, end: true },
  { to: '/movimientos', label: 'Movimientos', icon: ArrowLeftRight },
  { to: '/tarjetas', label: 'Tarjetas', icon: CreditCard },
  { to: '/cuentas', label: 'Cuentas y perfiles', icon: UsersRound },
  { to: '/comisiones', label: 'Comisiones', icon: HandCoins },
  { to: '/ares', label: '4R3S Inventory', icon: Store },
  { to: '/asistente', label: 'Asistente', icon: Sparkles },
  { to: '/ajustes', label: 'Ajustes', icon: Settings2 },
] as const;

function DesktopAside() {
  const openTxnSheet = useUi((s) => s.openTxnSheet);
  const txns = useStore((s) => s.txns);
  return (
    <aside className="desktop-aside" aria-label="Navegación de Áureo">
      <div className="desktop-aside__brand">
        <BrandMark size={46} />
        <div>
          <strong>Áureo</strong>
          <span>Tu dinero, con claridad dorada</span>
        </div>
      </div>

      <button type="button" className="btn btn--primary btn--lg desktop-aside__cta" onClick={() => openTxnSheet({ type: 'expense' })}>
        <Plus size={18} /> Nuevo movimiento
      </button>

      <nav className="desktop-aside__nav">
        {ASIDE_LINKS.map((l) => {
          const Icon = l.icon;
          return (
            <NavLink
              key={l.to}
              to={l.to}
              end={'end' in l ? l.end : false}
              className={({ isActive }) => cx('desktop-aside__link', isActive && 'is-active')}
            >
              <Icon size={18} />
              <span>{l.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="desktop-aside__foot">
        <LayoutDashboard size={15} />
        <span>{txns.length} movimientos guardados en este dispositivo · by 4R3S</span>
      </div>
    </aside>
  );
}

const BOTTOM_LINKS = [
  { to: '/', label: 'Inicio', icon: House, end: true },
  { to: '/movimientos', label: 'Movimientos', icon: ArrowLeftRight },
  { to: '/tarjetas', label: 'Tarjetas', icon: CreditCard },
  { to: '/asistente', label: 'Asistente', icon: Sparkles },
] as const;

function BottomNav() {
  const openTxnSheet = useUi((s) => s.openTxnSheet);
  const left = BOTTOM_LINKS.slice(0, 2);
  const right = BOTTOM_LINKS.slice(2);

  const renderLink = (l: (typeof BOTTOM_LINKS)[number]) => {
    const Icon = l.icon;
    return (
      <NavLink
        key={l.to}
        to={l.to}
        end={'end' in l ? l.end : false}
        className={({ isActive }) => cx('bottom-nav__item', isActive && 'is-active')}
      >
        <Icon size={20} strokeWidth={1.9} />
        <span>{l.label}</span>
      </NavLink>
    );
  };

  return (
    <nav className="bottom-nav" aria-label="Navegación principal">
      {left.map(renderLink)}
      <button
        type="button"
        className="bottom-nav__fab"
        onClick={() => openTxnSheet({ type: 'expense' })}
        aria-label="Registrar nuevo movimiento"
      >
        <span className="bottom-nav__fab-ring" aria-hidden="true" />
        <Plus size={25} strokeWidth={2.4} />
      </button>
      {right.map(renderLink)}
    </nav>
  );
}

/* ───────────────────────────── Shell ───────────────────────────── */

function Shell() {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  // Atajo de teclado en escritorio: "n" abre nuevo movimiento; "/" va a movimientos.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        useUi.getState().openTxnSheet({ type: 'expense' });
      } else if (e.key === '/') {
        e.preventDefault();
        navigate('/movimientos');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  return (
    <div className="app-shell">
      <DesktopAside />
      <div className="app-frame">
        <motion.div
          key={location.pathname}
          className="route-view"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/movimientos" element={<Movements />} />
            <Route path="/tarjetas" element={<Cards />} />
            <Route path="/cuentas" element={<Accounts />} />
            <Route path="/comisiones" element={<Comisiones />} />
            <Route path="/ares" element={<Ares />} />
            <Route path="/asistente" element={<Assistant />} />
            <Route path="/ajustes" element={<Ajustes />} />
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </motion.div>
        <BottomNav />
      </div>

      <RatesAutoRefresh />
      <TxnForm />
      <TxnDetailSheet />
      <RatesSheet />
      <AppMenu />
    </div>
  );
}

/* ───────────────────────────── App ───────────────────────────── */

export default function App() {
  useThemeEffect();
  const onboarded = useStore((s) => s.settings.onboarded);

  return (
    <>
      <HashRouter>
        {onboarded ? (
          <Shell />
        ) : (
          <div className="onboarding-frame">
            <Onboarding />
          </div>
        )}
      </HashRouter>
      <UpdateBanner />
      <ToastHost />
    </>
  );
}
