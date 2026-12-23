import { useEffect, useState, type FormEvent } from 'react';
import { Save, Trash2, TriangleAlert } from 'lucide-react';
import { Sheet } from './ui/Sheet';
import { DynamicIcon } from './DynamicIcon';
import { useStore } from '../store/useStore';
import { useUi } from '../store/useUi';
import {
  ACCOUNT_COLORS,
  ACCOUNT_ICON_OPTIONS,
  ACCOUNT_PRESETS,
  ACCOUNT_TYPE_LABEL,
} from '../lib/defaults';
import { CURRENCIES, CURRENCY_META, fmt, fmtUsd, parseAmount, amountToInput } from '../lib/money';
import { sourceBalance, sourceById } from '../lib/finance';
import type { AccountType, CurrencyCode } from '../lib/types';
import { cx } from '../lib/utils';

/** Hoja para crear o editar una cuenta / billetera / efectivo de un perfil. */
export function AccountFormSheet({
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
  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const txns = useStore((s) => s.txns);
  const fx = useStore((s) => s.fx);
  const display = useStore((s) => s.settings.baseDisplay);
  const saveAccount = useStore((s) => s.saveAccount);
  const deleteSource = useStore((s) => s.deleteSource);
  const toast = useUi((s) => s.toast);

  const [name, setName] = useState('');
  const [profileId, setProfileId] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [balanceStr, setBalanceStr] = useState('');
  const [color, setColor] = useState(ACCOUNT_COLORS[0]);
  const [icon, setIcon] = useState<string>('landmark');
  const [provider, setProvider] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);

  const existing = editId ? accounts.find((a) => a.id === editId) : undefined;

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirming(false);
    const acc = editId ? accounts.find((a) => a.id === editId) : undefined;
    if (acc) {
      const current = sourceBalance(acc, txns);
      setName(acc.name);
      setProfileId(acc.profileId);
      setType(acc.type);
      setCurrency(acc.currency);
      setBalanceStr(amountToInput(current));
      setColor(acc.color);
      setIcon(acc.icon);
      setProvider(acc.provider ?? '');
      setNote(acc.note ?? '');
    } else {
      setName('');
      setProfileId(presetProfileId || profiles[0]?.id || '');
      setType('bank');
      setCurrency('USD');
      setBalanceStr('');
      setColor(ACCOUNT_COLORS[0]);
      setIcon('landmark');
      setProvider('');
      setNote('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editId, presetProfileId]);

  const applyPreset = (idx: number) => {
    const p = ACCOUNT_PRESETS[idx];
    if (!p) return;
    setName(p.name);
    setProvider(p.provider);
    setType(p.type);
    setCurrency(p.currency);
    setColor(p.color);
    setIcon(p.icon);
    setError('');
  };

  const parsedBalance = parseAmount(balanceStr);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Escribe un nombre para la cuenta.');
    if (!profileId) return setError('Elige el perfil al que pertenece.');
    saveAccount(
      {
        name: name.trim(),
        profileId,
        type,
        currency,
        initialBalance: parsedBalance,
        color,
        icon,
        provider: provider.trim() || undefined,
        note: note.trim() || undefined,
      },
      editId ?? undefined,
    );
    toast(editId ? 'Cuenta actualizada.' : 'Cuenta creada.', 'success');
    onClose();
  };

  const handleDelete = () => {
    if (!editId) return;
    const res = deleteSource(editId);
    toast(
      res === 'archived'
        ? 'La cuenta tiene movimientos: se archivó para no perder el historial.'
        : 'Cuenta eliminada.',
      'info',
    );
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editId ? 'Editar cuenta' : 'Nueva cuenta'}
      subtitle={existing ? `${existing.name} · ${ACCOUNT_TYPE_LABEL[existing.type]}` : 'Bancos, billeteras, efectivo, cripto o inversión.'}
      footer={
        confirming ? (
          <div className="confirm-box">
            <div className="confirm-box__text">
              <TriangleAlert size={17} />
              <span>
                {txns.some((t) => t.movements.some((m) => m.sourceId === editId))
                  ? 'Esta cuenta tiene movimientos. Se archivará: dejará de contar en tus saldos, pero su historial se conserva.'
                  : '¿Eliminar esta cuenta? Esta acción no se puede deshacer.'}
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
            <button type="submit" form="account-form" className="btn btn--primary btn--grow">
              <Save size={16} /> {editId ? 'Guardar cambios' : 'Crear cuenta'}
            </button>
          </div>
        )
      }
    >
      <form id="account-form" className="form" onSubmit={handleSubmit} noValidate>
        {!editId && (
          <div className="field">
            <span className="field__label">Plantillas rápidas</span>
            <div className="preset-rail">
              {ACCOUNT_PRESETS.map((p, i) => (
                <button
                  key={p.name}
                  type="button"
                  className={cx('preset-chip', name === p.name && currency === p.currency && type === p.type && 'is-active')}
                  onClick={() => applyPreset(i)}
                >
                  <span className="preset-chip__icon" style={{ color: p.color, background: `color-mix(in oklab, ${p.color} 15%, var(--surface))` }}>
                    <DynamicIcon name={p.icon} size={15} />
                  </span>
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="form-grid">
          <label className="field">
            <span className="field__label">Nombre</span>
            <input
              className="field__input"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="Ej. Banesco, Binance Spot…"
              maxLength={40}
            />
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
            <span className="field__label">Tipo</span>
            <div className="select-wrap">
              <select className="field__select" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
                {(Object.keys(ACCOUNT_TYPE_LABEL) as AccountType[]).map((t) => (
                  <option key={t} value={t}>{ACCOUNT_TYPE_LABEL[t]}</option>
                ))}
              </select>
            </div>
          </label>
          <label className="field">
            <span className="field__label">Moneda</span>
            <div className="select-wrap">
              <select className="field__select" value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>{CURRENCY_META[c].name} ({c})</option>
                ))}
              </select>
            </div>
          </label>
        </div>

        <label className="field">
          <span className="field__label">{editId ? 'Saldo actual' : 'Saldo inicial'} <em>({currency})</em></span>
          <div className="amount-input">
            <span className="amount-input__cur">{CURRENCY_META[currency].symbol}</span>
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
            {editId
              ? 'Al guardar ajustamos el saldo inicial para que el saldo actual quede exactamente en este monto.'
              : `En la vista activa son ≈ ${fmtUsd(currency === 'USD' || currency === 'USDT' ? parsedBalance : parsedBalance * (currency === 'VES' ? 1 / (fx.valuation === 'binance' ? fx.binance.usd : fx.bcv.usd) : fx.eurUsd), display, fx)}.`}
            {currency === 'VES' ? ' Los montos en Bs se valoran con la tasa configurada.' : ''}
          </span>
        </label>

        <div className="form-grid">
          <label className="field">
            <span className="field__label">Proveedor / banco <em>(opcional)</em></span>
            <input className="field__input" value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="Ej. Banesco, Binance" maxLength={30} />
          </label>
          <div className="field">
            <span className="field__label">Icono</span>
            <div className="icon-picker">
              {ACCOUNT_ICON_OPTIONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  className={cx('icon-picker__btn', icon === ic && 'is-active')}
                  onClick={() => setIcon(ic)}
                  aria-label={ic}
                  aria-pressed={icon === ic}
                >
                  <DynamicIcon name={ic} size={17} />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="field">
          <span className="field__label">Color</span>
          <div className="color-picker">
            {ACCOUNT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={cx('color-dot', color === c && 'is-active')}
                style={{ background: c }}
                onClick={() => setColor(c)}
                aria-label={`Color ${c}`}
                aria-pressed={color === c}
              />
            ))}
          </div>
        </div>

        <label className="field">
          <span className="field__label">Nota <em>(opcional)</em></span>
          <textarea className="field__input field__textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Detalle para ti, por ejemplo: cuenta para gastos del hogar." maxLength={160} />
        </label>

        {currency !== 'USD' && (
          <p className="form-preview">
            Saldo de referencia: <strong>{fmt(parsedBalance, currency)}</strong> ≈ <strong>{fmtUsd(currency === 'USDT' ? parsedBalance : currency === 'VES' ? parsedBalance * (1 / (fx.valuation === 'binance' ? fx.binance.usd : fx.bcv.usd)) : parsedBalance * fx.eurUsd, display, fx)}</strong>
          </p>
        )}
        {error && <p className="form-error" role="alert"><TriangleAlert size={15} /> {error}</p>}
      </form>
    </Sheet>
  );
}
