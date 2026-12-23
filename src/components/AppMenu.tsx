import { Landmark, Settings2, HandCoins, Store, ChevronRight, Moon, Sun, SunMoon, Sparkles, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Sheet } from './ui/Sheet';
import { BrandMark } from './illustrations/Illustrations';
import { useUi } from '../store/useUi';
import { useStore } from '../store/useStore';
import { cx } from '../lib/utils';

const LINKS = [
  { path: '/cuentas', label: 'Cuentas y perfiles', desc: 'Saldos por persona o negocio', icon: Landmark, accent: '#1E9E72' },
  { path: '/comisiones', label: 'Comisiones', desc: 'Reglas, simulador y cobros', icon: HandCoins, accent: '#C9963C' },
  { path: '/ares', label: '4R3S Inventory', desc: 'Puente con tu POS Ares', icon: Store, accent: '#3B82C4' },
  { path: '/ajustes', label: 'Ajustes', desc: 'Tasas, IA, respaldo y tema', icon: Settings2, accent: '#6B5BD2' },
] as const;

export function AppMenu() {
  const open = useUi((s) => s.menuOpen);
  const setOpen = useUi((s) => s.setMenuOpen);
  const navigate = useNavigate();
  const profileCount = useStore((s) => s.profiles.length);
  const ruleCount = useStore((s) => s.feeRules.filter((r) => r.active).length);
  const theme = useStore((s) => s.settings.theme);
  const aresEnabled = useStore((s) => s.settings.ares.enabled);
  const setSettings = useStore((s) => s.setSettings);
  const totalLabel = useStore((s) => s.profiles.length);

  const themeMeta = {
    light: { label: 'Claro', icon: Sun },
    dark: { label: 'Oscuro', icon: Moon },
    auto: { label: 'Automático', icon: SunMoon },
  }[theme];
  const ThemeIcon = themeMeta.icon;
  const nextTheme = theme === 'light' ? 'dark' : theme === 'dark' ? 'auto' : 'light';

  const go = (path: string) => {
    setOpen(false);
    navigate(path);
  };

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="Panel Áureo"
      subtitle={`${profileCount} ${profileCount === 1 ? 'perfil' : 'perfiles'} · ${totalLabel ? 'tus finanzas, con claridad' : ''}`}
      headerRight={
        <span className="menu-brand">
          <BrandMark size={30} />
        </span>
      }
    >
      <div className="menu">
        <div className="menu__grid">
          {LINKS.map((item) => {
            const Icon = item.icon;
            const badge =
              item.path === '/cuentas'
                ? `${profileCount}`
                : item.path === '/comisiones'
                  ? `${ruleCount} activas`
                  : item.path === '/ares'
                    ? aresEnabled
                      ? 'Conectado'
                      : 'Importar'
                    : undefined;
            return (
              <button key={item.path} type="button" className="menu__item" onClick={() => go(item.path)}>
                <span className="menu__icon" style={{ color: item.accent, background: `color-mix(in oklab, ${item.accent} 14%, var(--surface))` }}>
                  <Icon size={20} />
                </span>
                <span className="menu__text">
                  <span className="menu__label">
                    {item.label}
                    {badge && <span className={cx('menu__badge', item.path === '/ares' && aresEnabled && 'is-good')}>{badge}</span>}
                  </span>
                  <span className="menu__desc">{item.desc}</span>
                </span>
                <ChevronRight size={17} className="menu__chev" />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="menu__theme"
          onClick={() => setSettings({ theme: nextTheme })}
          aria-label={`Tema ${themeMeta.label}. Cambiar a ${nextTheme}`}
        >
          <span className="menu__theme-left">
            <ThemeIcon size={18} />
            <span>
              <strong>Tema {themeMeta.label.toLowerCase()}</strong>
              <small>Cambiar apariencia de Áureo</small>
            </span>
          </span>
          <span className="menu__theme-cta">Cambiar</span>
        </button>

        <div className="menu__foot">
          <span className="menu__foot-brand"><Sparkles size={13} /> Áureo 1.0.4 · by 4R3S</span>
          <span>Hecho para Venezuela 🇻🇪</span>
        </div>
        <button type="button" className="sr-only" onClick={() => setOpen(false)}><X size={14} /> Cerrar</button>
      </div>
    </Sheet>
  );
}
