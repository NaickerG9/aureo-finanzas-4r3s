import { useEffect, useMemo, useState } from 'react';
import { Save, Trash2 } from 'lucide-react';
import { Sheet } from './ui/Sheet';
import { CategoryBadge } from './CategoryBadge';
import { useStore } from '../store/useStore';
import { useUi } from '../store/useUi';
import { budgetStatuses, categoriesFor } from '../lib/finance';
import { fmtUsd, num, parseAmount } from '../lib/money';

/**
 * Hoja para administrar presupuestos mensuales por categoría.
 * Se edita el límite en USD (la vista se convierte si el usuario prefiere Bs).
 */
export function BudgetSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const budgets = useStore((s) => s.budgets);
  const categories = useStore((s) => s.categories);
  const txns = useStore((s) => s.txns);
  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const fx = useStore((s) => s.fx);
  const display = useStore((s) => s.settings.baseDisplay);
  const setBudget = useStore((s) => s.setBudget);
  const removeBudget = useStore((s) => s.removeBudget);
  const toast = useUi((s) => s.toast);

  const db = { budgets, categories, txns, accounts, cards, fx };
  const expenseCats = useMemo(() => categoriesFor(db, 'expense'), [categories]);
  const statuses = useMemo(() => budgetStatuses(db, new Date()), [budgets, txns, accounts, cards, fx, categories]);
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    const next: Record<string, string> = {};
    for (const c of expenseCats) {
      const b = budgets.find((x) => x.categoryId === c.id);
      next[c.id] = b ? String(b.limitUsd) : '';
    }
    setValues(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = () => {
    let changed = 0;
    for (const c of expenseCats) {
      const raw = (values[c.id] ?? '').trim();
      const had = budgets.some((b) => b.categoryId === c.id);
      if (!raw) {
        if (had) {
          removeBudget(c.id);
          changed += 1;
        }
        continue;
      }
      const limit = parseAmount(raw);
      if (limit > 0) {
        const prev = budgets.find((b) => b.categoryId === c.id)?.limitUsd ?? 0;
        if (Math.abs(prev - limit) > 0.001) {
          setBudget(c.id, limit);
          changed += 1;
        }
      }
    }
    toast(changed > 0 ? 'Presupuestos actualizados.' : 'No había cambios por guardar.', changed > 0 ? 'success' : 'info');
    onClose();
  };

  const unitLabel = display === 'USD' ? 'USD' : display === 'BCV' ? 'Bs BCV' : 'Bs Binance';

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Presupuestos del mes"
      subtitle={`Límites mensuales por categoría en USD. Los ves en ${unitLabel}.`}
      footer={
        <button type="button" className="btn btn--primary btn--full btn--lg" onClick={save}>
          <Save size={17} /> Guardar presupuestos
        </button>
      }
    >
      <div className="budget-sheet">
        <div className="budget-sheet__hint">
          Deja un campo vacío para quitar el presupuesto de esa categoría. Los gastos del mes se comparan automáticamente.
        </div>
        <div className="budget-sheet__list">
          {expenseCats.map((c) => {
            const st = statuses.find((s) => s.category.id === c.id);
            const raw = values[c.id] ?? '';
            const parsed = parseAmount(raw);
            return (
              <div key={c.id} className="budget-edit-row">
                <CategoryBadge category={c} size={36} />
                <div className="budget-edit-row__main">
                  <span className="budget-edit-row__name">{c.name}</span>
                  <span className="budget-edit-row__meta">
                    {st ? `Gastado ${fmtUsd(st.spentUsd, display, fx)} de ${fmtUsd(st.limitUsd, display, fx)}` : 'Sin presupuesto asignado'}
                  </span>
                </div>
                <div className="budget-edit-row__input">
                  <span>$</span>
                  <input
                    inputMode="decimal"
                    placeholder="—"
                    value={raw}
                    onChange={(e) => setValues((v) => ({ ...v, [c.id]: e.target.value }))}
                    aria-label={`Presupuesto mensual para ${c.name} en USD`}
                  />
                </div>
                {raw && parsed > 0 && display !== 'USD' && (
                  <span className="budget-edit-row__alt">≈ {fmtUsd(parsed, display, fx)}</span>
                )}
                {!raw && <span className="budget-edit-row__alt" aria-hidden="true" />}
                {budgets.some((b) => b.categoryId === c.id) && (
                  <button
                    type="button"
                    className="icon-btn icon-btn--sm budget-edit-row__clear"
                    onClick={() => setValues((v) => ({ ...v, [c.id]: '' }))}
                    aria-label={`Quitar presupuesto de ${c.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <p className="budget-sheet__foot-note">
          {budgets.length > 0
            ? `Tienes ${budgets.length} ${budgets.length === 1 ? 'presupuesto activo' : 'presupuestos activos'} · ${num(budgets.reduce((s, b) => s + b.limitUsd, 0), 0)} USD en total.`
            : 'Aún no tienes presupuestos. Escribe un límite en las categorías que quieras controlar.'}
        </p>
      </div>
    </Sheet>
  );
}
