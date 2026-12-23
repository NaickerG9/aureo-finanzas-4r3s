import { useEffect, useState } from 'react';
import { CalendarDays, Pencil, StickyNote, Trash2, TriangleAlert } from 'lucide-react';
import { Sheet } from './ui/Sheet';
import { CategoryBadge } from './CategoryBadge';
import { useStore } from '../store/useStore';
import { useUi } from '../store/useUi';
import {
  categoryById,
  formatFullDate,
  formatTime,
  sourceById,
  sourceColor,
  sourceKindLabel,
  txnMovements,
  txnSignedUsd,
  txnTypeLabel,
  txnUsd,
} from '../lib/finance';
import { fmt, fmtUsd } from '../lib/money';
import { hapticTap } from '../lib/files';

/** Hoja de detalle de un movimiento: desglose, comisión vinculada, editar y eliminar. */
export function TxnDetailSheet() {
  const detailId = useUi((s) => s.txnDetailId);
  const closeDetail = useUi((s) => s.closeTxnDetail);
  const openTxnSheet = useUi((s) => s.openTxnSheet);
  const toast = useUi((s) => s.toast);

  const txns = useStore((s) => s.txns);
  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const categories = useStore((s) => s.categories);
  const fx = useStore((s) => s.fx);
  const display = useStore((s) => s.settings.baseDisplay);
  const deleteTxn = useStore((s) => s.deleteTxn);

  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    setConfirming(false);
  }, [detailId]);

  const db = { accounts, cards, categories, fx, txns };
  const txn = detailId ? txns.find((t) => t.id === detailId) : undefined;

  const linkedFee = txn?.linkedTxnId ? txns.find((t) => t.id === txn.linkedTxnId) : undefined;
  const parent = txn?.linkedTxnId ? undefined : txn?.type === 'fee' ? txns.find((t) => t.linkedTxnId === txn.id) : undefined;
  const parentFee = txn && txn.type !== 'fee' && txn.linkedTxnId ? linkedFee : undefined;

  useEffect(() => {
    if (detailId && !txn) closeDetail();
  }, [detailId, txn, closeDetail]);

  if (!txn) return <Sheet open={false} onClose={closeDetail}><span /></Sheet>;

  const cat = categoryById(db, txn.categoryId);
  const signed = txn.type === 'transfer' ? -txnUsd(db, txn) : txnSignedUsd(db, txn);
  const isIncomeSide = txn.type === 'income' || txn.type === 'fee';
  const date = new Date(txn.date);
  const refs = txnMovements(db, txn);
  const rule = txn.feeRuleId ? useStore.getState().feeRules.find((r) => r.id === txn.feeRuleId) : undefined;

  const handleEdit = () => {
    const id = txn.id;
    closeDetail();
    openTxnSheet({ type: txn.type, editId: id });
  };

  const handleDelete = () => {
    void hapticTap();
    deleteTxn(txn.id);
    toast(
      txn.linkedTxnId && linkedFee
        ? 'Movimiento y su comisión eliminados.'
        : txn.type === 'fee'
          ? 'Comisión eliminada.'
          : 'Movimiento eliminado.',
      'success',
    );
    closeDetail();
  };

  return (
    <Sheet
      open={Boolean(detailId && txn)}
      onClose={closeDetail}
      title="Detalle del movimiento"
      subtitle={`${txnTypeLabel(txn.type)} · ${formatFullDate(date)} · ${formatTime(date)}`}
      footer={
        confirming ? (
          <div className="confirm-box">
            <div className="confirm-box__text">
              <TriangleAlert size={17} />
              <span>
                ¿Eliminar «{txn.title}»?
                {txn.linkedTxnId && linkedFee
                  ? ' También se eliminará la comisión vinculada.'
                  : txn.type === 'fee' && parent
                    ? ' El movimiento principal se conservará sin comisión.'
                    : ''}
              </span>
            </div>
            <div className="confirm-box__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setConfirming(false)}>
                Cancelar
              </button>
              <button type="button" className="btn btn--danger" onClick={handleDelete}>
                Sí, eliminar
              </button>
            </div>
          </div>
        ) : (
          <div className="sheet-actions">
            <button type="button" className="btn btn--ghost btn--danger-text" onClick={() => setConfirming(true)}>
              <Trash2 size={17} /> Eliminar
            </button>
            <button type="button" className="btn btn--primary" onClick={handleEdit}>
              <Pencil size={16} /> Editar
            </button>
          </div>
        )
      }
    >
      <div className="txn-detail">
        <div className="txn-detail__hero">
          <CategoryBadge category={cat ?? { icon: 'shapes', color: '#8A8578', name: 'Otros' }} size={46} />
          <p className="txn-detail__title">{txn.title}</p>
          <p className={`txn-detail__amount ${isIncomeSide ? 'is-income' : 'is-expense'}`}>
            {isIncomeSide ? '+' : '−'}{fmtUsd(Math.abs(signed), display, fx)}
          </p>
          {display !== 'USD' && (
            <p className="txn-detail__alt">
              {fmtUsd(Math.abs(signed), 'USD', fx)} · Bs BCV {fmt(Math.abs(signed) * fx.bcv.usd, 'VES')} · Binance {fmt(Math.abs(signed) * fx.binance.usd, 'VES')}
            </p>
          )}
          {display === 'USD' && (
            <p className="txn-detail__alt">
              ≈ {fmt(Math.abs(signed) * fx.bcv.usd, 'VES')} al BCV · {fmt(Math.abs(signed) * fx.binance.usd, 'VES')} en Binance
            </p>
          )}
        </div>

        <div className="txn-detail__facts">
          <div className="fact">
            <span className="fact__label">Tipo</span>
            <span className="fact__value">{txnTypeLabel(txn.type)}</span>
          </div>
          <div className="fact">
            <span className="fact__label">Categoría</span>
            <span className="fact__value">{cat?.name ?? (txn.type === 'transfer' ? 'Transferencia' : 'Sin categoría')}</span>
          </div>
          <div className="fact">
            <span className="fact__label">
              <CalendarDays size={13} /> Fecha
            </span>
            <span className="fact__value">{formatFullDate(date)} · {formatTime(date)}</span>
          </div>
        </div>

        <div className="txn-detail__section">
          <h4 className="section-mini-title">{txn.type === 'transfer' ? 'Movimientos de la transferencia' : 'Fuentes afectadas'}</h4>
          <div className="movement-list">
            {refs.map(({ source, amount }) => {
              const profile = useStore.getState().profiles.find((p) => p.id === source.profileId);
              return (
                <div key={source.id} className="movement-row">
                  <span className="movement-row__dot" style={{ background: sourceColor(source) }} />
                  <span className="movement-row__main">
                    <span className="movement-row__name">{source.name}</span>
                    <span className="movement-row__meta">
                      {profile?.name ?? 'Sin perfil'} · {sourceKindLabel(source)}
                    </span>
                  </span>
                  <span className={`movement-row__amount ${amount >= 0 ? 'is-income' : 'is-expense'}`}>
                    {amount >= 0 ? '+' : '−'}{fmt(Math.abs(amount), source.currency)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {txn.type === 'fee' && parent && (
          <div className="txn-detail__callout">
            <span className="callout__icon"><Trash2 size={15} /></span>
            <div>
              <p className="callout__title">Comisión de «{parent.title}»</p>
              <p className="callout__text">
                {rule
                  ? `Regla ${rule.name}: ${rule.percent}%${rule.fixed > 0 ? ` + ${fmt(rule.fixed, rule.fixedCurrency)}` : ''}`
                  : txn.note || 'Cobro vinculado al movimiento principal.'}
              </p>
            </div>
          </div>
        )}

        {parentFee && (
          <div className="txn-detail__callout">
            <span className="callout__icon"><Pencil size={15} /></span>
            <div>
              <p className="callout__title">Comisión cobrada: {fmtUsd(txnUsd(db, parentFee), display, fx)}</p>
              <p className="callout__text">
                {parentFee.title}
                {parentFee.movements[0]
                  ? ` · abonada en ${sourceById(db, parentFee.movements[0].sourceId)?.name ?? 'cuenta destino'}`
                  : ''}
                . Se edita o elimina junto con este movimiento.
              </p>
            </div>
          </div>
        )}

        {txn.posInvoiceId?.startsWith('ares:') && (
          <div className="txn-detail__callout">
            <span className="callout__icon"><StickyNote size={15} /></span>
            <div>
              <p className="callout__title">Venta importada de 4R3S Inventory</p>
              <p className="callout__text">Factura POS #{txn.posInvoiceId.replace('ares:', '')}.</p>
            </div>
          </div>
        )}

        {txn.note && (
          <div className="txn-detail__note">
            <StickyNote size={15} />
            <p>{txn.note}</p>
          </div>
        )}
      </div>
    </Sheet>
  );
}
