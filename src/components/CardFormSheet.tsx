import { useEffect, useState, type FormEvent } from 'react';
import { Save, Trash2, TriangleAlert } from 'lucide-react';
import { Sheet } from './ui/Sheet';
import { CardFace } from './CardFace';
import { useStore } from '../store/useStore';
import { useUi } from '../store/useUi';
import { CARD_PRESETS, CARD_THEMES, CARD_TYPE_LABEL } from '../lib/defaults';
import { CURRENCIES, CURRENCY_META, amountToInput, parseAmount } from '../lib/money';
import { sourceBalance } from '../lib/finance';
import type { Card, CardType, CurrencyCode } from '../lib/types';
import { cx } from '../lib/utils';

const NETWORKS: Card['network'][] = ['Visa', 'Mastercard', 'Amex', 'Otra'];

/** Hoja para crear o editar una tarjeta (débito, crédito, virtual o prepago). */
export function CardFormSheet({
  open,
  editId,
  presetProfileId,
  onClose,
}: {
  open: boolean;
  editId?: string | null;
  presetProfileId?: string;
  onClose: () => void;
}) {
  const profiles = useStore((s) => s.profiles);
  const cards = useStore((s) => s.cards);
  const txns = useStore((s) => s.txns);
  const saveCard = useStore((s) => s.saveCard);
  const deleteSource = useStore((s) => s.deleteSource);
  const toast = useUi((s) => s.toast);

  const [name, setName] = useState('');
  const [profileId, setProfileId] = useState('');
  const [issuer, setIssuer] = useState('');
  const [network, setNetwork] = useState<Card['network']>('Visa');
  const [cardType, setCardType] = useState<CardType>('debit');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [last4, setLast4] = useState('');
  const [balanceStr, setBalanceStr] = useState('');
  const [creditLimitStr, setCreditLimitStr] = useState('');
  const [closingDay, setClosingDay] = useState('25');
  const [dueDay, setDueDay] = useState('5');
  const [theme, setTheme] = useState('gold');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);

  const existing = editId ? cards.find((c) => c.id === editId) : undefined;

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirming(false);
    const card = editId ? cards.find((c) => c.id === editId) : undefined;
    if (card) {
      const current = sourceBalance(card, txns);
      setName(card.name);
      setProfileId(card.profileId);
      setIssuer(card.issuer);
      setNetwork(card.network);
      setCardType(card.cardType);
      setCurrency(card.currency);
      setLast4(card.last4);
      setBalanceStr(amountToInput(card.cardType === 'credit' ? Math.abs(current) : current));
      setCreditLimitStr(card.creditLimit ? amountToInput(card.creditLimit) : '');
      setClosingDay(String(card.closingDay ?? 25));
      setDueDay(String(card.dueDay ?? 5));
      setTheme(card.theme);
      setNote(card.note ?? '');
    } else {
      setName('');
      setProfileId(presetProfileId || profiles[0]?.id || '');
      setIssuer('');
      setNetwork('Visa');
      setCardType('debit');
      setCurrency('USD');
      setLast4('');
      setBalanceStr('');
      setCreditLimitStr('');
      setClosingDay('25');
      setDueDay('5');
      setTheme('gold');
      setNote('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editId, presetProfileId]);

  const applyPreset = (idx: number) => {
    const p = CARD_PRESETS[idx];
    if (!p) return;
    setIssuer(p.issuer);
    setName(p.name === 'Tarjeta personalizada' ? '' : p.name);
    setNetwork(p.network);
    setCardType(p.cardType);
    setTheme(p.theme);
    setCurrency(p.currency);
    setError('');
  };

  const owner = profiles.find((p) => p.id === profileId);
  const digits = last4.replace(/\D/g, '').slice(0, 4);
  const effectiveLast4 = digits.padStart(4, '0');
  const previewCard: Card = {
    kind: 'card',
    id: 'preview',
    name: name || 'Mi tarjeta',
    profileId,
    issuer: issuer || 'Áureo',
    network,
    cardType,
    currency,
    last4: effectiveLast4,
    initialBalance: 0,
    theme,
    createdAt: new Date().toISOString(),
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Escribe un nombre para la tarjeta.');
    if (!profileId) return setError('Elige el perfil de la tarjeta.');
    if (!issuer.trim()) return setError('Escribe el emisor (Binance, VNL, Banesco…).');
    if (digits.length !== 4) return setError('Escribe los últimos 4 dígitos de la tarjeta.');
    const parsed = parseAmount(balanceStr);
    const balance = cardType === 'credit' ? -Math.abs(parsed) : parsed;
    const limit = parseAmount(creditLimitStr);
    const closeDay = Math.min(31, Math.max(1, Math.round(parseAmount(closingDay) || 25)));
    const payDay = Math.min(31, Math.max(1, Math.round(parseAmount(dueDay) || 5)));
    saveCard(
      {
        name: name.trim(),
        profileId,
        issuer: issuer.trim(),
        network,
        cardType,
        currency,
        last4: digits,
        initialBalance: balance,
        creditLimit: cardType === 'credit' && limit > 0 ? limit : undefined,
        closingDay: cardType === 'credit' ? closeDay : undefined,
        dueDay: cardType === 'credit' ? payDay : undefined,
        theme,
        note: note.trim() || undefined,
      },
      editId ?? undefined,
    );
    toast(editId ? 'Tarjeta actualizada.' : 'Tarjeta agregada.', 'success');
    onClose();
  };

  const handleDelete = () => {
    if (!editId) return;
    const res = deleteSource(editId);
    toast(
      res === 'archived'
        ? 'La tarjeta tiene movimientos: se archivó para conservar el historial.'
        : 'Tarjeta eliminada.',
      'info',
    );
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editId ? 'Editar tarjeta' : 'Nueva tarjeta'}
      subtitle="Solo guardamos los últimos 4 dígitos: nunca el número completo ni el CVV."
      footer={
        confirming ? (
          <div className="confirm-box">
            <div className="confirm-box__text">
              <TriangleAlert size={17} />
              <span>
                {txns.some((t) => t.movements.some((m) => m.sourceId === editId))
                  ? 'Esta tarjeta tiene movimientos. Se archivará: dejará de contar en tus saldos, pero su historial se conserva.'
                  : '¿Eliminar esta tarjeta? Esta acción no se puede deshacer.'}
              </span>
            </div>
            <div className="confirm-box__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setConfirming(false)}>Cancelar</button>
              <button type="button" className="btn btn--danger" onClick={handleDelete}>Sí, eliminar</button>
            </div>
          </div>
        ) : (
          <div className="sheet-actions">
            {editId && (
              <button type="button" className="btn btn--ghost btn--danger-text" onClick={() => setConfirming(true)}>
                <Trash2 size={16} /> Eliminar
              </button>
            )}
            <button type="submit" form="card-form" className="btn btn--primary btn--grow">
              <Save size={16} /> {editId ? 'Guardar cambios' : 'Agregar tarjeta'}
            </button>
          </div>
        )
      }
    >
      <form id="card-form" className="form" onSubmit={handleSubmit} noValidate>
        <div className="card-form__preview">
          <CardFace card={previewCard} profile={owner} size="md" />
        </div>

        <div className="field">
          <span className="field__label">Plantillas de tarjeta</span>
          <div className="preset-rail">
            {CARD_PRESETS.map((p, i) => (
              <button
                key={p.name}
                type="button"
                className={cx('preset-chip', theme === p.theme && issuer === p.issuer && 'is-active')}
                onClick={() => applyPreset(i)}
              >
                <span className="preset-chip__icon" style={{ color: p.color, background: `color-mix(in oklab, ${p.color} 15%, var(--surface))` }}>
                  {p.issuer.slice(0, 1)}
                </span>
                {p.name === 'Tarjeta personalizada' ? 'Otra' : p.issuer}
              </button>
            ))}
          </div>
        </div>

        <div className="form-grid">
          <label className="field">
            <span className="field__label">Nombre</span>
            <input className="field__input" value={name} onChange={(e) => { setName(e.target.value); setError(''); }} placeholder="Ej. Binance Card" maxLength={36} />
          </label>
          <label className="field">
            <span className="field__label">Perfil</span>
            <div className="select-wrap">
              <select className="field__select" value={profileId} onChange={(e) => setProfileId(e.target.value)}>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          </label>
        </div>

        <div className="form-grid">
          <label className="field">
            <span className="field__label">Emisor</span>
            <input className="field__input" value={issuer} onChange={(e) => { setIssuer(e.target.value); setError(''); }} placeholder="Binance, VNL, Zinli, Banesco…" maxLength={24} />
          </label>
          <label className="field">
            <span className="field__label">Tipo</span>
            <div className="select-wrap">
              <select className="field__select" value={cardType} onChange={(e) => setCardType(e.target.value as CardType)}>
                {(Object.keys(CARD_TYPE_LABEL) as CardType[]).map((t) => (
                  <option key={t} value={t}>{CARD_TYPE_LABEL[t]}</option>
                ))}
              </select>
            </div>
          </label>
        </div>

        <div className="form-grid form-grid--3">
          <label className="field">
            <span className="field__label">Red</span>
            <div className="select-wrap">
              <select className="field__select" value={network} onChange={(e) => setNetwork(e.target.value as Card['network'])}>
                {NETWORKS.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </label>
          <label className="field">
            <span className="field__label">Moneda</span>
            <div className="select-wrap">
              <select className="field__select" value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </label>
          <label className="field">
            <span className="field__label">Últimos 4</span>
            <input
              className="field__input field__input--digits"
              inputMode="numeric"
              value={last4}
              onChange={(e) => { setLast4(e.target.value.replace(/\D/g, '').slice(0, 4)); setError(''); }}
              placeholder="4821"
              maxLength={4}
              autoComplete="off"
            />
          </label>
        </div>

        <label className="field">
          <span className="field__label">
            {cardType === 'credit' ? 'Deuda actual' : editId ? 'Saldo actual' : 'Saldo inicial'} <em>({currency})</em>
          </span>
          <div className="amount-input">
            <span className="amount-input__cur">{cardType === 'credit' ? '−' : CURRENCY_META[currency].symbol}</span>
            <input
              className="amount-input__field"
              inputMode="decimal"
              placeholder="0,00"
              value={balanceStr}
              onChange={(e) => setBalanceStr(e.target.value)}
            />
            <span className="amount-input__suffix">{currency}</span>
          </div>
          <span className="field__hint">
            {cardType === 'credit'
              ? 'Escribe cuánto debes hoy en positivo; Áureo lo registra como saldo negativo (deuda) y lo descuenta de tu patrimonio.'
              : editId
                ? 'Al guardar ajustamos el saldo inicial para que el saldo actual quede exactamente en este monto.'
                : 'Puedes dejarlo vacío o en 0 y registrar movimientos después.'}
          </span>
        </label>

        {cardType === 'credit' && (
          <div className="form-grid form-grid--3">
            <label className="field">
              <span className="field__label">Límite <em>({currency})</em></span>
              <div className="amount-input amount-input--sm">
                <span className="amount-input__cur">{CURRENCY_META[currency].symbol}</span>
                <input className="amount-input__field" inputMode="decimal" placeholder="800" value={creditLimitStr} onChange={(e) => setCreditLimitStr(e.target.value)} />
              </div>
            </label>
            <label className="field">
              <span className="field__label">Día de corte</span>
              <input className="field__input" inputMode="numeric" value={closingDay} onChange={(e) => setClosingDay(e.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="25" />
            </label>
            <label className="field">
              <span className="field__label">Día de pago</span>
              <input className="field__input" inputMode="numeric" value={dueDay} onChange={(e) => setDueDay(e.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="5" />
            </label>
          </div>
        )}

        <div className="field">
          <span className="field__label">Diseño de la tarjeta</span>
          <div className="theme-picker">
            {CARD_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                className={cx('theme-swatch', `theme-swatch--${t.id}`, theme === t.id && 'is-active')}
                data-theme={t.id}
                onClick={() => setTheme(t.id)}
                aria-pressed={theme === t.id}
                title={t.label}
              >
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          <span className="field__label">Nota <em>(opcional)</em></span>
          <textarea className="field__input field__textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej. Tarjeta virtual para suscripciones." maxLength={160} />
        </label>

        {error && <p className="form-error" role="alert"><TriangleAlert size={15} /> {error}</p>}
      </form>
    </Sheet>
  );
}
