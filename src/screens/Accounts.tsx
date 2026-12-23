import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronRight, CreditCard, Pencil, Plus, Sparkles, UserPlus, Wallet } from 'lucide-react';
import { ScreenHeader } from '../components/ScreenHeader';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { DynamicIcon } from '../components/DynamicIcon';
import { AccountFormSheet } from '../components/AccountFormSheet';
import { CardFormSheet } from '../components/CardFormSheet';
import { ProfileFormSheet } from '../components/ProfileFormSheet';
import { useStore } from '../store/useStore';
import {
  activeSources,
  creditDebtUsd,
  profileTotalUsd,
  sourceBalance,
  sourceBalanceUsd,
  sourceKindLabel,
  totalUsd,
} from '../lib/finance';
import { fmt, fmtUsd, num, round2 } from '../lib/money';
import { cx } from '../lib/utils';

const CARD_COLOR: Record<string, string> = {
  binance: '#E0A63A',
  vnl: '#7C5CFF',
  zinli: '#18A5C9',
  wally: '#0FA37F',
  banesco: '#0E5AA7',
  bancamiga: '#E36A1E',
  obsidian: '#3B4252',
  gold: '#C9963C',
  emerald: '#1E9E72',
  violet: '#6B5BD2',
  rose: '#D6577E',
  silver: '#8A94A6',
};

export function Accounts() {
  const [params, setParams] = useSearchParams();
  const profiles = useStore((s) => s.profiles);
  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const txns = useStore((s) => s.txns);
  const fx = useStore((s) => s.fx);
  const display = useStore((s) => s.settings.baseDisplay);

  const [accountSheet, setAccountSheet] = useState<{ open: boolean; editId?: string | null; profileId?: string }>({ open: false });
  const [cardSheet, setCardSheet] = useState<{ open: boolean; editId?: string | null; profileId?: string }>({ open: false });
  const [profileSheet, setProfileSheet] = useState<{ open: boolean; editId?: string | null }>({ open: false });

  const perfilParam = params.get('perfil');
  const filterId = perfilParam && profiles.some((p) => p.id === perfilParam) ? perfilParam : 'all';

  useEffect(() => {
    if (params.get('nuevoPerfil')) {
      setProfileSheet({ open: true, editId: null });
      const next = new URLSearchParams(params);
      next.delete('nuevoPerfil');
      setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const setFilter = (id: string) => {
    const next = new URLSearchParams(params);
    next.delete('nuevoPerfil');
    if (id === 'all') next.delete('perfil');
    else next.set('perfil', id);
    setParams(next, { replace: true });
  };

  const miniDb = useMemo(() => ({ accounts, cards, txns, fx }), [accounts, cards, txns, fx]);
  const total = totalUsd(miniDb);
  const debt = creditDebtUsd(miniDb);
  const liquid = round2(total + debt);
  const active = activeSources(miniDb);
  const visibleProfiles = filterId === 'all' ? profiles : profiles.filter((p) => p.id === filterId);

  const activeDisplayCount = active.length;

  return (
    <div className="screen accounts-screen">
      <ScreenHeader
        eyebrow="Personas y negocios"
        title="Cuentas y perfiles"
        subtitle="Cada perfil consolida sus propias cuentas y tarjetas. Los saldos se muestran en la vista que elijas."
        action={
          <button type="button" className="btn btn--soft btn--sm" onClick={() => setProfileSheet({ open: true, editId: null })}>
            <UserPlus size={15} /> Perfil
          </button>
        }
      />

      <section className="accounts-summary">
        <span className="accounts-summary__glow" aria-hidden="true" />
        <div className="accounts-summary__top">
          <span className="accounts-summary__label">Saldo consolidado</span>
          <span className="accounts-summary__count"><Sparkles size={12} /> {profiles.length} {profiles.length === 1 ? 'perfil' : 'perfiles'} · {activeDisplayCount} {activeDisplayCount === 1 ? 'fuente' : 'fuentes'}</span>
        </div>
        <p className="accounts-summary__value">{fmtUsd(total, display, fx)}</p>
        <p className="accounts-summary__alt">
          {display === 'USD'
            ? `${fmt(total * fx.bcv.usd, 'VES')} al BCV · ${fmt(total * fx.binance.usd, 'VES')} en Binance`
            : `${fmtUsd(total, 'USD', fx)} USD · ${fmtUsd(total, display === 'BCV' ? 'BINANCE' : 'BCV', fx)} ${display === 'BCV' ? 'en Binance' : 'al BCV'}`}
        </p>
        <div className="accounts-summary__split">
          <div>
            <span>Disponible sin crédito</span>
            <strong>{fmtUsd(liquid, display, fx)}</strong>
          </div>
          <div>
            <span>Deuda en tarjetas</span>
            <strong>{fmtUsd(debt, display, fx)}</strong>
          </div>
        </div>
      </section>

      <div className="filter-rail" role="tablist" aria-label="Filtrar por perfil">
        <button type="button" role="tab" aria-selected={filterId === 'all'} className={cx('filter-chip', filterId === 'all' && 'is-active')} onClick={() => setFilter('all')}>
          <span className="filter-chip__all">✦</span> Todos
        </button>
        {profiles.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={filterId === p.id} className={cx('filter-chip', filterId === p.id && 'is-active')} onClick={() => setFilter(p.id)}>
            <Avatar profile={p} size={24} /> {p.name}
          </button>
        ))}
        <button type="button" className="filter-chip filter-chip--add" onClick={() => setProfileSheet({ open: true, editId: null })}>
          <Plus size={15} /> Nuevo
        </button>
      </div>

      {visibleProfiles.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<UserPlus size={22} />}
            title="Sin perfiles todavía"
            text="Crea un perfil para agrupar tus cuentas y tarjetas."
            action={<button type="button" className="btn btn--primary" onClick={() => setProfileSheet({ open: true, editId: null })}><Plus size={16} /> Nuevo perfil</button>}
          />
        </div>
      ) : (
        visibleProfiles.map((p) => {
          const own = active.filter((s) => s.profileId === p.id);
          const accs = own.filter((s) => s.kind === 'account');
          const cds = own.filter((s) => s.kind === 'card');
          return (
            <section key={p.id} className="card profile-block">
              <div className="profile-block__head">
                <div className="profile-block__id">
                  <Avatar profile={p} size={48} ring />
                  <div>
                    <h2 className="profile-block__name">{p.name}</h2>
                    <p className="profile-block__meta">
                      {p.relation || 'Perfil'} · {accs.length} {accs.length === 1 ? 'cuenta' : 'cuentas'} · {cds.length} {cds.length === 1 ? 'tarjeta' : 'tarjetas'}
                    </p>
                  </div>
                </div>
                <div className="profile-block__total">
                  <span>Saldo consolidado</span>
                  <strong>{fmtUsd(profileTotalUsd(miniDb, p.id), display, fx)}</strong>
                </div>
              </div>

              <div className="profile-block__actions">
                <button type="button" className="btn btn--soft btn--sm" onClick={() => setProfileSheet({ open: true, editId: p.id })}>
                  <Pencil size={14} /> Editar perfil
                </button>
                <button type="button" className="btn btn--soft btn--sm" onClick={() => setAccountSheet({ open: true, editId: null, profileId: p.id })}>
                  <Plus size={14} /> Cuenta
                </button>
                <button type="button" className="btn btn--soft btn--sm" onClick={() => setCardSheet({ open: true, editId: null, profileId: p.id })}>
                  <Plus size={14} /> Tarjeta
                </button>
              </div>

              {own.length === 0 ? (
                <div className="profile-block__empty">
                  <span className="profile-block__empty-icon"><Wallet size={20} /></span>
                  <p>Este perfil aún no tiene cuentas ni tarjetas.</p>
                  <div className="profile-block__empty-actions">
                    <button type="button" className="btn btn--primary btn--sm" onClick={() => setAccountSheet({ open: true, editId: null, profileId: p.id })}>
                      <Plus size={14} /> Agregar cuenta
                    </button>
                    <button type="button" className="btn btn--soft btn--sm" onClick={() => setCardSheet({ open: true, editId: null, profileId: p.id })}>
                      <Plus size={14} /> Agregar tarjeta
                    </button>
                  </div>
                </div>
              ) : (
                <div className="source-list">
                  {own.map((s) => {
                    const bal = sourceBalance(s, txns);
                    const usd = sourceBalanceUsd(miniDb, s);
                    const isCard = s.kind === 'card';
                    const color = isCard ? CARD_COLOR[s.theme] ?? '#C9963C' : s.color;
                    const isCredit = isCard && s.cardType === 'credit';
                    return (
                      <button
                        key={s.id}
                        type="button"
                        className="source-row"
                        onClick={() => (isCard ? setCardSheet({ open: true, editId: s.id }) : setAccountSheet({ open: true, editId: s.id }))}
                      >
                        <span className="source-row__icon" style={{ color, background: `color-mix(in oklab, ${color} 15%, var(--surface))` }}>
                          {isCard ? <CreditCard size={19} /> : <DynamicIcon name={s.icon} size={19} />}
                        </span>
                        <span className="source-row__main">
                          <span className="source-row__name">{s.name}</span>
                          <span className="source-row__meta">
                            {isCard ? `${s.issuer} · •••• ${s.last4}` : (s.provider || sourceKindLabel(s))}
                            {isCredit && s.creditLimit ? ` · Límite ${fmtUsd(s.creditLimit * (s.currency === 'USD' ? 1 : 1 / fx.bcv.usd), display, fx)}` : ''}
                          </span>
                          {isCredit && s.creditLimit ? (
                            <span className="source-row__credit">
                              <span className="progress progress--xs">
                                <span className="progress__fill" style={{ width: `${Math.min(100, Math.max(2, (Math.abs(Math.min(0, bal)) / s.creditLimit) * 100))}%`, background: Math.abs(Math.min(0, bal)) / s.creditLimit > 0.7 ? 'var(--coral)' : color }} />
                              </span>
                              <small>{num((Math.abs(Math.min(0, bal)) / s.creditLimit) * 100, 0)} % usado</small>
                            </span>
                          ) : (
                            <span className="source-row__meta source-row__meta--type">{sourceKindLabel(s)} · {s.currency}</span>
                          )}
                        </span>
                        <span className="source-row__right">
                          <span className={cx('source-row__amount', usd < 0 && 'is-debt')}>{fmtUsd(usd, display, fx)}</span>
                          <span className="source-row__orig">{fmt(bal, s.currency)}</span>
                        </span>
                        <ChevronRight size={16} className="source-row__chev" />
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })
      )}

      <p className="screen-footnote">
        <Sparkles size={12} /> Toca una cuenta o tarjeta para editarla. Si tiene movimientos, al eliminarla se archiva para conservar el historial.
      </p>

      <AccountFormSheet
        open={accountSheet.open}
        editId={accountSheet.editId}
        presetProfileId={accountSheet.profileId}
        onClose={() => setAccountSheet({ open: false })}
      />
      <CardFormSheet
        open={cardSheet.open}
        editId={cardSheet.editId}
        presetProfileId={cardSheet.profileId}
        onClose={() => setCardSheet({ open: false })}
      />
      <ProfileFormSheet
        open={profileSheet.open}
        editId={profileSheet.editId}
        onClose={() => setProfileSheet({ open: false })}
        onDeleted={(id) => {
          if (filterId === id) setFilter('all');
        }}
      />
    </div>
  );
}
