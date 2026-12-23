import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  ChevronRight,
  CreditCard,
  Pencil,
  Plus,
  ReceiptText,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { ScreenHeader } from '../components/ScreenHeader';
import { CardFace } from '../components/CardFace';
import { CardFormSheet } from '../components/CardFormSheet';
import { TxnRow } from '../components/TxnRow';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { useStore } from '../store/useStore';
import { useUi } from '../store/useUi';
import { sourceBalance, sourceBalanceUsd, sourceKindLabel } from '../lib/finance';
import { fmtUsd, num, usdPerUnit } from '../lib/money';
import { cx } from '../lib/utils';
import { CARD_TYPE_LABEL } from '../lib/defaults';
import type { Card } from '../lib/types';

const NEXT_DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Próxima fecha (día del mes) a partir de hoy para corte o pago. */
function nextDayLabel(day: number, now = new Date()): string {
  const d = Math.min(31, Math.max(1, day));
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), Math.min(d, new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()));
  const next = thisMonth.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    ? new Date(now.getFullYear(), now.getMonth() + 1, Math.min(d, new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate()))
    : thisMonth;
  return `${NEXT_DAYS[next.getDay()]} ${next.getDate()} ${MONTHS_SHORT[next.getMonth()]}`;
}

export function Cards() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const profiles = useStore((s) => s.profiles);
  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const txns = useStore((s) => s.txns);
  const fx = useStore((s) => s.fx);
  const display = useStore((s) => s.settings.baseDisplay);
  const openTxnSheet = useUi((s) => s.openTxnSheet);
  const openTxnDetail = useUi((s) => s.openTxnDetail);

  const activeCards = useMemo(
    () => cards.filter((c) => !c.archived).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [cards],
  );

  const [selectedId, setSelectedId] = useState<string>(() => params.get('tarjeta') ?? '');
  const [sheet, setSheet] = useState<{ open: boolean; editId?: string | null; profileId?: string }>({ open: false });

  useEffect(() => {
    const wanted = params.get('tarjeta');
    if (wanted && cards.some((c) => c.id === wanted && !c.archived)) setSelectedId(wanted);
    if (params.get('nueva')) {
      setSheet({ open: true, editId: null });
      const next = new URLSearchParams(params);
      next.delete('nueva');
      setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const selected: Card | undefined = activeCards.find((c) => c.id === selectedId) ?? activeCards[0];

  useEffect(() => {
    if (selected && selected.id !== selectedId) setSelectedId(selected.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id]);

  const miniDb = useMemo(() => ({ accounts, cards, txns, fx }), [accounts, cards, txns, fx]);

  const cardTxns = useMemo(() => {
    if (!selected) return [];
    return txns
      .filter((t) => t.movements.some((m) => m.sourceId === selected.id))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [txns, selected]);

  const owner = selected ? profiles.find((p) => p.id === selected.profileId) : undefined;

  return (
    <div className="screen cards-screen">
      <ScreenHeader
        eyebrow="Débito, crédito, prepago y virtual"
        title="Tus tarjetas"
        subtitle="Binance Card, VNL, Zinli, Banesco y más. Solo guardamos los últimos 4 dígitos: nunca el número completo ni el CVV."
        action={
          <button type="button" className="btn btn--soft btn--sm" onClick={() => setSheet({ open: true, editId: null })}>
            <Plus size={15} /> Nueva
          </button>
        }
      />

      {activeCards.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<CreditCard size={23} />}
            title="Aún no tienes tarjetas"
            text="Agrega tus tarjetas de débito, crédito, prepago o virtuales para controlar su saldo y sus movimientos."
            action={
              <button type="button" className="btn btn--primary" onClick={() => setSheet({ open: true, editId: null })}>
                <Plus size={17} /> Agregar mi primera tarjeta
              </button>
            }
          />
        </div>
      ) : (
        <>
          <div className="cards-rail" role="tablist" aria-label="Tus tarjetas">
            {activeCards.map((c) => {
              const p = profiles.find((x) => x.id === c.profileId);
              const isActive = selected?.id === c.id;
              return (
                <motion.div
                  key={c.id}
                  className={cx('cards-rail__item', isActive && 'is-active')}
                  role="tab"
                  aria-selected={isActive}
                  layout
                >
                  <CardFace card={c} profile={p} size="lg" onClick={() => setSelectedId(c.id)} selected={isActive} />
                </motion.div>
              );
            })}
          </div>
          <div className="cards-dots" aria-hidden="true">
            {activeCards.map((c) => (
              <span key={c.id} className={cx('cards-dots__dot', selected?.id === c.id && 'is-active')} />
            ))}
          </div>
        </>
      )}

      {selected && (
        <motion.section
          key={selected.id}
          className="card card-detail"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="card-detail__head">
            <div className="card-detail__id">
              <span className="card-detail__icon" style={{ color: '#C9963C' }}>
                <CreditCard size={20} />
              </span>
              <div>
                <h2 className="card-detail__name">{selected.name}</h2>
                <p className="card-detail__meta">
                  {selected.issuer} · {selected.network} •••• {selected.last4} · {CARD_TYPE_LABEL[selected.cardType]}
                </p>
              </div>
            </div>
            {owner && (
              <span className="card-detail__owner">
                <Avatar profile={owner} size={26} /> {owner.name}
              </span>
            )}
          </div>

          {(() => {
            const balance = sourceBalance(selected, txns);
            const usd = sourceBalanceUsd(miniDb, selected);
            const isCredit = selected.cardType === 'credit';
            const limitUsd = selected.creditLimit ? selected.creditLimit * usdPerUnit(selected.currency, fx) : 0;
            const usedUsd = Math.max(0, -usd);
            const pctUsed = limitUsd > 0 ? Math.min(100, Math.max(0, (usedUsd / limitUsd) * 100)) : 0;
            const availableUsd = limitUsd > 0 ? Math.max(0, limitUsd - usedUsd) : 0;
            const otherViews = (['USD', 'BCV', 'BINANCE'] as const).filter((v) => v !== display);
            return (
              <>
                <div className="card-detail__balance">
                  <span className="card-detail__balance-label">
                    {isCredit ? 'Deuda actual' : 'Saldo disponible'}
                  </span>
                  <p className={cx('card-detail__amount', balance < 0 && 'is-debt')}>
                    {isCredit ? (balance < 0 ? '−' : '') : ''}
                    {fmtUsd(Math.abs(usd), display, fx)}
                  </p>
                  <p className="card-detail__alt">
                    {otherViews.map((v, i) => (
                      <span key={v}>
                        {i > 0 && ' · '}
                        {fmtUsd(usd, v, fx)}
                        {v === 'USD' ? ' USD' : v === 'BCV' ? ' al BCV' : ' en Binance'}
                      </span>
                    ))}
                  </p>
                </div>

                {isCredit && limitUsd > 0 && (
                  <div className="credit-box">
                    <div className="credit-box__row">
                      <span>Crédito usado</span>
                      <strong>{fmtUsd(usedUsd, display, fx)} de {fmtUsd(limitUsd, display, fx)}</strong>
                    </div>
                    <div className="progress">
                      <span
                        className="progress__fill"
                        style={{
                          width: `${Math.max(2, pctUsed)}%`,
                          background: pctUsed > 70 ? 'var(--coral)' : 'var(--gold)',
                        }}
                      />
                    </div>
                    <div className="credit-box__foot">
                      <span>{num(pctUsed, 0)} % usado</span>
                      <span>Disponible {fmtUsd(availableUsd, display, fx)}</span>
                    </div>
                  </div>
                )}

                {isCredit && (selected.closingDay || selected.dueDay) && (
                  <div className="card-detail__dates">
                    {selected.closingDay && (
                      <div className="date-tile">
                        <span className="date-tile__label"><CalendarClock size={14} /> Próximo corte</span>
                        <strong>{nextDayLabel(selected.closingDay)}</strong>
                        <small>Día {selected.closingDay} de cada mes</small>
                      </div>
                    )}
                    {selected.dueDay && (
                      <div className="date-tile date-tile--due">
                        <span className="date-tile__label"><ReceiptText size={14} /> Próximo pago</span>
                        <strong>{nextDayLabel(selected.dueDay)}</strong>
                        <small>Día {selected.dueDay} de cada mes</small>
                      </div>
                    )}
                  </div>
                )}

                <div className="card-detail__actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--grow"
                    onClick={() => openTxnSheet({ type: 'expense', presetSourceId: selected.id })}
                  >
                    <ArrowUpRight size={16} /> Registrar gasto
                  </button>
                  {isCredit ? (
                    <button
                      type="button"
                      className="btn btn--soft btn--grow"
                      onClick={() => openTxnSheet({ type: 'transfer', presetToSourceId: selected.id })}
                    >
                      <ArrowLeftRight size={16} /> Pagar tarjeta
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--soft btn--grow"
                      onClick={() => openTxnSheet({ type: 'transfer', presetSourceId: selected.id })}
                    >
                      <ArrowLeftRight size={16} /> Transferir
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setSheet({ open: true, editId: selected.id })}
                    aria-label={`Editar ${selected.name}`}
                  >
                    <Pencil size={17} />
                  </button>
                </div>

                {selected.note && (
                  <p className="card-detail__note">
                    <Sparkles size={13} /> {selected.note}
                  </p>
                )}

                <div className="card-detail__facts">
                  <span><Wallet size={13} /> {sourceKindLabel(selected)}</span>
                  <i />
                  <span>Moneda {selected.currency}</span>
                  <i />
                  <span>{cardTxns.length} {cardTxns.length === 1 ? 'movimiento' : 'movimientos'}</span>
                </div>
              </>
            );
          })()}
        </motion.section>
      )}

      {selected && (
        <section className="section cards-movs">
          <div className="section-head">
            <div>
              <p className="eyebrow">Actividad de {selected.name}</p>
              <h2 className="section-title">Movimientos recientes</h2>
            </div>
            {cardTxns.length > 0 && (
              <button type="button" className="link-btn" onClick={() => navigate(`/movimientos?source=${selected.id}&periodo=all`)}>
                Ver todos <ChevronRight size={15} />
              </button>
            )}
          </div>
          {cardTxns.length > 0 ? (
            <div className="card txn-card">
              {cardTxns.slice(0, 6).map((t, i) => (
                <TxnRow key={t.id} txn={t} index={i} onClick={() => openTxnDetail(t.id)} />
              ))}
            </div>
          ) : (
            <div className="card">
              <EmptyState
                compact
                icon={<CreditCard size={20} />}
                title="Sin movimientos en esta tarjeta"
                text="Registra un gasto o una transferencia y aparecerá aquí."
                action={
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => openTxnSheet({ type: 'expense', presetSourceId: selected.id })}
                  >
                    <Plus size={15} /> Registrar gasto
                  </button>
                }
              />
            </div>
          )}
        </section>
      )}

      {accounts.length + cards.length > 0 && activeCards.length > 0 && (
        <p className="screen-footnote">
          <Sparkles size={12} /> Los pagos a tarjetas de crédito se hacen con «Pagar tarjeta» desde cualquiera de tus cuentas.
        </p>
      )}

      <CardFormSheet
        open={sheet.open}
        editId={sheet.editId}
        presetProfileId={sheet.profileId}
        onClose={() => setSheet({ open: false })}
      />
    </div>
  );
}
