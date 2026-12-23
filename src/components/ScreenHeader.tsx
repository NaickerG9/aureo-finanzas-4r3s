import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, LayoutGrid } from 'lucide-react';
import { useUi } from '../store/useUi';

export function ScreenHeader({
  eyebrow,
  title,
  subtitle,
  backTo = '/',
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  backTo?: string;
  action?: ReactNode;
}) {
  const navigate = useNavigate();
  const setMenuOpen = useUi((s) => s.setMenuOpen);
  return (
    <header className="screen-head">
      <div className="screen-head__row">
        <button type="button" className="icon-btn" onClick={() => navigate(backTo)} aria-label="Volver al inicio">
          <ArrowLeft size={19} />
        </button>
        <div className="screen-head__titles">
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h1 className="screen-head__title">{title}</h1>
        </div>
        <div className="screen-head__actions">
          {action}
          <button type="button" className="icon-btn icon-btn--menu" onClick={() => setMenuOpen(true)} aria-label="Abrir panel Áureo">
            <LayoutGrid size={19} />
            <span className="icon-btn__dot" />
          </button>
        </div>
      </div>
      {subtitle && <p className="screen-head__subtitle">{subtitle}</p>}
    </header>
  );
}
