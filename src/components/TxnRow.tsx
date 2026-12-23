import { motion } from 'framer-motion';
import { categoryById, primarySource, txnSignedUsd, txnUsd } from '../lib/finance';
import { fmtUsd, fmt } from '../lib/money';
import type { Txn } from '../lib/types';
import { useStore } from '../store/useStore';
import { CategoryBadge } from './CategoryBadge';
import { HandCoins, Send } from 'lucide-react';

interface TxnRowProps {
  txn: Txn;
  onClick?: () => void;
  index?: number;
  /** Muestra la fecha corta (para búsquedas globales). */
  showDate?: boolean;
}

/** Fila de movimiento: icono de categoría, concepto, fuente y monto convertido a la vista activa. */
export function TxnRow({ txn, onClick, index = 0, showDate }: TxnRowProps) {
  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const categories = useStore((s) => s.categories);
  const fx = useStore((s) => s.fx);
  const display = useStore((s) => s.settings.baseDisplay);
  const dbMini = { accounts, cards, fx };

  const cat = categoryById({ categories }, txn.categoryId);
  const source = primarySource(dbMini, txn);
  const isIncomeSide = txn.type === 'income' || txn.type === 'fee';
  const signedUsd = txn.type === 'transfer' ? -txnUsd(dbMini, txn) : txnSignedUsd(dbMini, txn);
  const amount = fmtUsd(Math.abs(signedUsd), display, fx, { decimals: Math.abs(signedUsd) % 1 === 0 ? 0 : 2 });
  const sign = isIncomeSide ? '+' : '−';

  const d = new Date(txn.date);
  const dateLabel = showDate
    ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
    : '';

  let subtitle = cat?.name ?? 'Sin categoría';
  if (txn.type === 'transfer') {
    const refs = txn.movements
      .map((m) => ({ m, src: [...accounts, ...cards].find((x) => x.id === m.sourceId) }))
      .filter((x) => Boolean(x.src));
    const from = refs.find((r) => r.m.amount < 0) ?? refs[0];
    const to = refs.find((r) => r.m.amount > 0) ?? refs[refs.length - 1];
    if (from?.src && to?.src) {
      subtitle = `${from.src.name} → ${to.src.name}`;
    } else {
      subtitle = 'Transferencia';
    }
  } else if (source) {
    const orig = fmt(Math.abs(txn.movements[0]?.amount ?? 0), source.currency);
    subtitle = source.currency === display || (display !== 'USD' && source.currency === 'VES')
      ? `${cat?.name ?? 'Sin categoría'} · ${orig}`
      : `${cat?.name ?? 'Sin categoría'} · ${source.name}`;
  }

  return (
    <motion.button
      type="button"
      className={`txn-row ${onClick ? '' : 'txn-row--static'}`}
      onClick={onClick}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.025, 0.2) }}
    >
      {txn.type === 'transfer' ? (
        <span className="cat-badge cat-badge--transfer" style={{ width: 38, height: 38 }} aria-hidden="true">
          <Send size={17} />
        </span>
      ) : txn.type === 'fee' ? (
        <span className="cat-badge cat-badge--fee" style={{ width: 38, height: 38 }} aria-hidden="true">
          <HandCoins size={17} />
        </span>
      ) : (
        <CategoryBadge category={cat ?? { icon: 'shapes', color: '#8A8578', name: 'Otros' }} />
      )}
      <span className="txn-row__main">
        <span className="txn-row__title">
          <span className="txn-row__title-text">{txn.title}</span>
          {txn.linkedTxnId && txn.type !== 'fee' && (
            <span className="txn-row__fee-tag" title="Incluye comisión cobrada">+ comisión</span>
          )}
        </span>
        <span className="txn-row__sub">
          {showDate && <span className="txn-row__date">{dateLabel}</span>}
          {subtitle}
        </span>
      </span>
      <span className="txn-row__right">
        <span className={`txn-row__amount ${isIncomeSide ? 'is-income' : txn.type === 'transfer' ? 'is-transfer' : 'is-expense'}`}>
          {sign}{amount}
        </span>
        {display !== 'USD' && (
          <span className="txn-row__alt">{fmtUsd(Math.abs(signedUsd), 'USD', fx)}</span>
        )}
      </span>
    </motion.button>
  );
}
