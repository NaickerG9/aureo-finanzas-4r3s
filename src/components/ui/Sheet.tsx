import { type ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { cx } from '../../lib/utils';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  headerRight?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  /** Evita el padding inferior del cuerpo (útil para listas con su propio layout). */
  flush?: boolean;
}

export function Sheet({ open, onClose, title, subtitle, headerRight, footer, children, flush }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="sheet-layer">
          <motion.div
            className="sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
          />
          <motion.div
            className="sheet"
            role="dialog"
            aria-modal="true"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38, mass: 0.9 }}
          >
            <div className="sheet__handle" aria-hidden="true" />
            {(title || headerRight) && (
              <div className="sheet__head">
                <div className="sheet__heading">
                  {title && <h3 className="sheet__title">{title}</h3>}
                  {subtitle && <p className="sheet__subtitle">{subtitle}</p>}
                </div>
                <div className="sheet__head-actions">
                  {headerRight}
                  <button type="button" className="icon-btn icon-btn--sm" onClick={onClose} aria-label="Cerrar">
                    <X size={18} />
                  </button>
                </div>
              </div>
            )}
            <div className={cx('sheet__body', flush && 'sheet__body--flush')}>{children}</div>
            {footer && <div className="sheet__foot">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
