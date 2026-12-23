import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, HandCoins, Info, Landmark, Wallet } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Sheet } from './ui/Sheet';
import { Segmented } from './ui/Segmented';
import { Avatar } from './ui/Avatar';
import { useUi } from '../store/useUi';
import { useStore, defaultTxnTitle } from '../store/useStore';
import {
  activeSources,
  categoriesFor,
  commissionUsd,
  feeAmountForDestination,
  isoFromDateInput,
  sourceById,
  sourceColor,
  sourceKindLabel,
  toDateInput,
  transferTargetAmount,
  txnUsd,
} from '../lib/finance';
import { amountToInput, convertBetween, fmt, fmtUsd, num, parseAmount, toUsd, usdPerUnit } from '../lib/money';
import { fmtTriple } from '../lib/localAssistant';
import { renderInline } from './RichText';
import type { TxnDraft, TxnType } from '../lib/types';
import { hapticTap } from '../lib/files';

const TYPE_OPTIONS: { id: TxnType; label: string; icon: ReactNode }[] = [
  { id: 'expense', label: 'Gasto', icon: <ArrowUpRight size={14} /> },
  { id: 'income', label: 'Ingreso', icon: <ArrowDownLeft size={14} /> },
  { id: 'transfer', label: 'Transferir', icon: <ArrowLeftRight size={14} /> },
  { id: 'fee', label: 'Comisión', icon: <HandCoins size={14} /> },
];

const SUBMIT_LABEL: Record<TxnType, string> = {
  expense: 'Guardar gasto',
  income: 'Guardar ingreso',
  transfer: 'Guardar transferencia',
  fee: 'Cobrar comisión',
};

function SourceSelect({
  label,
  value,
  onChange,
  sources,
  profiles,
  placeholder,
  excludeId,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
  sources: ReturnType<typeof activeSources>;
  profiles: { id: string; name: string; color: string; emoji?: string }[];
  placeholder: string;
  excludeId?: string;
}) {
  const grouped = profiles
    .map((p) => ({ profile: p, items: sources.filter((s) => s.profileId === p.id && s.id !== excludeId) }))
    .filter((g) => g.items.length > 0);
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      <div className="select-wrap">
        <select className="field__select" value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{placeholder}</option>
          {grouped.map((g) => (
            <optgroup key={g.profile.id} label={g.profile.name}>
              {g.items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.currency}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
    </label>
  );
}

/** Formulario global de movimientos: gasto, ingreso, transferencia y comisión. */
export function TxnForm() {
  const sheet = useUi((s) => s.txnSheet);
  const close = useUi((s) => s.closeTxnSheet);
  const toast = useUi((s) => s.toast);
  const navigate = useNavigate();

  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const categories = useStore((s) => s.categories);
  const profiles = useStore((s) => s.profiles);
  const txns = useStore((s) => s.txns);
  const feeRules = useStore((s) => s.feeRules);
  const fx = useStore((s) => s.fx);
  const display = useStore((s) => s.settings.baseDisplay);
  const saveTxn = useStore((s) => s.saveTxn);

  const db = useMemo(() => ({ accounts, cards, categories, fx, txns }), [accounts, cards, categories, fx, txns]);
  const sources = useMemo(() => activeSources(db), [accounts, cards]); // eslint-disable-line react-hooks/exhaustive-deps
  const usableRules = useMemo(
    () => feeRules.filter((r) => r.destinationSourceId && sourceById(db, r.destinationSourceId)),
    [feeRules, accounts, cards], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const [type, setType] = useState<TxnType>('expense');
  const [amountStr, setAmountStr] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [toSourceId, setToSourceId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [ruleId, setRuleId] = useState('');
  const [baseStr, setBaseStr] = useState('');
  const [applyFee, setApplyFee] = useState(false);
  const [feeRuleId, setFeeRuleId] = useState('');
  const [dateStr, setDateStr] = useState(toDateInput(new Date()));
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const editId = sheet.editId;
  const old = editId ? txns.find((t) => t.id === editId) : undefined;

  // Rellenar el formulario cada vez que se abre (nuevo o edición).
  useEffect(() => {
    if (!sheet.open) return;
    setError('');
    const preset = sheet;
    const t: TxnType = preset.type ?? 'expense';
    const active = activeSources({ accounts, cards });
    const find = (id: string | undefined) => active.find((s) => s.id === id);

    if (editId) {
      const txn = txns.find((x) => x.id === editId);
      if (txn) {
        setType(txn.type);
        setTitle(txn.title);
        setNote(txn.note ?? '');
        setDateStr(toDateInput(new Date(txn.date)));
        const signed = txn.movements.find((m) => (txn.type === 'income' || txn.type === 'fee' ? m.amount > 0 : m.amount < 0)) ?? txn.movements[0];
        const other = txn.movements.find((m) => m !== signed);
        setCategoryId(txn.categoryId ?? '');

        if (txn.type === 'transfer') {
          setSourceId(signed?.sourceId ?? '');
          setToSourceId(other?.sourceId ?? '');
          setAmountStr(signed ? amountToInput(Math.abs(signed.amount)) : '');
        } else if (txn.type === 'fee') {
          const r = feeRules.find((x) => x.id === txn.feeRuleId) ?? feeRules.find((x) => x.destinationSourceId === signed?.sourceId);
          const ruleOut = r?.id ?? '';
          setRuleId(ruleOut);
          const feeTotalUsd = txnUsd(db, txn);
          const fixedUsd = r ? toUsd(r.fixed, r.fixedCurrency, fx) : 0;
          const base = r && r.percent > 0 ? Math.max(0, (feeTotalUsd - fixedUsd) / (r.percent / 100)) : 0;
          setBaseStr(base > 0 ? amountToInput(base) : '');
          setSourceId(signed?.sourceId ?? '');
          setApplyFee(false);
          setFeeRuleId('');
        } else {
          setSourceId(signed?.sourceId ?? '');
          setToSourceId('');
          setAmountStr(signed ? amountToInput(Math.abs(signed.amount)) : '');
          const linked = txn.linkedTxnId ? txns.find((x) => x.id === txn.linkedTxnId) : undefined;
          if (linked && linked.type === 'fee') {
            setApplyFee(true);
            setFeeRuleId(linked.feeRuleId ?? '');
            setSourceId(signed?.sourceId ?? '');
          } else {
            setApplyFee(false);
            setFeeRuleId('');
          }
        }
        return;
      }
    }

    // Nuevo movimiento
    setType(t);
    setTitle('');
    setNote('');
    setDateStr(toDateInput(new Date()));
    setApplyFee(false);
    setFeeRuleId('');
    setError('');
    const presetSrc = find(preset.presetSourceId) ?? (preset.presetSourceId ? sourceById({ accounts, cards }, preset.presetSourceId) : undefined);
    const presetTo = find(preset.presetToSourceId);

    if (t === 'fee') {
      const firstRule =
        usableRules.find((r) => r.id === preset.presetRuleId && r.active) ?? usableRules.find((r) => r.active);
      setRuleId(firstRule?.id ?? '');
      setBaseStr('');
      setSourceId(firstRule?.destinationSourceId ?? '');
      setToSourceId('');
      setCategoryId('cat-fee');
      setAmountStr('');
      return;
    }

    if (t === 'transfer') {
      const from = presetSrc ?? active[0];
      const to = presetTo ?? active.find((s) => s.id !== from?.id);
      setSourceId(from?.id ?? '');
      setToSourceId(to?.id ?? '');
      setCategoryId('');
      setAmountStr('');
      return;
    }

    const fallbackSource = active.find((s) => !(s.kind === 'card' && s.cardType === 'credit')) ?? active[0];
    const chosenSource = presetSrc ?? fallbackSource;
    setSourceId(chosenSource?.id ?? '');
    setToSourceId('');
    const cats = categoriesFor({ categories }, t === 'expense' ? 'expense' : 'income');
    const chosenCat = cats.find((c) => c.id === preset.presetCategoryId) ?? cats[0];
    setCategoryId(chosenCat?.id ?? '');
    setAmountStr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet.open, sheet.editId, sheet.type, sheet.presetSourceId, sheet.presetToSourceId, sheet.presetCategoryId, sheet.presetRuleId]);

  const source = sourceById(db, sourceId);
  const dest = sourceById(db, toSourceId);
  const amount = parseAmount(amountStr);
  const activeSourceList = sources.filter((s) => s.id !== sourceId);
  const cats = categoriesFor(db, type === 'income' ? 'income' : 'expense');
  const selectedCategory = categories.find((c) => c.id === categoryId);

  const feeOptions = usableRules.filter((r) => r.active || r.id === feeRuleId);
  const feeRule = feeOptions.find((r) => r.id === feeRuleId);
  const feeDest = feeRule ? sourceById(db, feeRule.destinationSourceId) : undefined;
  const feeBaseUsd = source ? toUsd(amount, source.currency, fx) : 0;
  const feeUsd = applyFee && feeRule ? commissionUsd(db, feeRule, feeBaseUsd) : 0;
  const feeDestAmount = feeRule && feeUsd > 0 ? feeAmountForDestination(db, feeUsd, feeRule.destinationSourceId) : 0;

  const selectedRule = usableRules.find((r) => r.id === ruleId) ?? (ruleId ? feeRules.find((r) => r.id === ruleId) : undefined);
  const selectedRuleDest = selectedRule ? sourceById(db, selectedRule.destinationSourceId) : undefined;
  const baseUsd = parseAmount(baseStr);
  const feeOnlyUsd = selectedRule ? commissionUsd(db, selectedRule, baseUsd) : 0;
  const feeOnlyDestAmount = selectedRule ? feeAmountForDestination(db, feeOnlyUsd, selectedRule.destinationSourceId) : 0;

  const transferReceive = source && dest && amount > 0 ? transferTargetAmount(db, source.id, dest.id, amount) : 0;
  const sameCurrency = source && dest ? source.currency === dest.currency : true;

  const handleTypeChange = (next: TxnType) => {
    setType(next);
    setError('');
    setAmountStr('');
    setBaseStr('');
    setApplyFee(false);
    setFeeRuleId('');
    setTitle('');
    if (next === 'fee') {
      const firstRule = usableRules.find((r) => r.active) ?? usableRules[0];
      setRuleId(firstRule?.id ?? '');
      setSourceId(firstRule?.destinationSourceId ?? '');
      setToSourceId('');
      setCategoryId('cat-fee');
    } else if (next === 'transfer') {
      const from = sources.find((s) => s.id === sourceId) ?? sources[0];
      const to = sources.find((s) => s.id !== from?.id);
      setSourceId(from?.id ?? '');
      setToSourceId(to?.id ?? '');
      setCategoryId('');
    } else {
      const list = categoriesFor(db, next === 'income' ? 'income' : 'expense');
      setCategoryId(list[0]?.id ?? '');
      if (!sourceId) {
        const src = sources.find((s) => !(s.kind === 'card' && s.cardType === 'credit')) ?? sources[0];
        setSourceId(src?.id ?? '');
      }
      setToSourceId('');
    }
  };

  const handleToChange = (next: string) => {
    setToSourceId(next);
    setError('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!source && type !== 'fee') return setError('Selecciona una cuenta o tarjeta.');
    const dateIso = isoFromDateInput(dateStr, old?.date);

    if (type === 'fee') {
      if (!selectedRule || !selectedRuleDest) return setError('Elige una regla de comisión con cuenta destino válida.');
      if (!(baseUsd > 0)) return setError('Escribe el monto base en USD sobre el que se calcula la comisión.');
      if (!(feeOnlyUsd > 0)) return setError('La comisión resultante es cero. Revisa el porcentaje o monto fijo de la regla.');
      if (!(feeOnlyDestAmount > 0)) return setError('El monto de la comisión es demasiado pequeño para la moneda destino.');
      const draft: TxnDraft = {
        type: 'fee',
        date: dateIso,
        title: title.trim() || `Comisión · ${selectedRule.name}`,
        categoryId: 'cat-fee',
        note: note.trim() || `Base: $${num(baseUsd, 2)} · Regla: ${selectedRule.name}`,
        movements: [{ sourceId: selectedRuleDest.id, amount: feeOnlyDestAmount }],
        feeRuleId: selectedRule.id,
      };
      saveTxn(editId, draft);
      void hapticTap();
      toast(`Comisión de ${fmtUsd(feeOnlyUsd, display, fx)} registrada.`, 'success');
      close();
      return;
    }

    if (!(amount > 0)) return setError('Escribe un monto mayor que cero.');

    let movements: TxnDraft['movements'] = [];
    let finalCategory: string | undefined = categoryId;
    let finalTitle = title.trim();

    if (type === 'transfer') {
      if (!dest) return setError('Elige la cuenta o tarjeta de destino.');
      if (dest.id === source!.id) return setError('La cuenta de origen y destino deben ser distintas.');
      if (!sameCurrency && !(transferReceive > 0)) return setError('No se pudo calcular la conversión entre monedas.');
      movements = [
        { sourceId: source!.id, amount: -amount },
        { sourceId: dest.id, amount: sameCurrency ? amount : transferReceive },
      ];
      finalCategory = undefined;
      finalTitle = finalTitle || 'Transferencia';
    } else {
      if (!categoryId) return setError('Elige una categoría.');
      const sign = type === 'expense' ? -1 : 1;
      movements = [{ sourceId: source!.id, amount: sign * amount }];
      finalTitle = finalTitle || defaultTxnTitle(type);
    }

    let feeDraft: TxnDraft['fee'];
    if (applyFee) {
      if (!feeRule || !feeDest) return setError('Elige una regla válida para la comisión o desactiva «Aplicar comisión».');
      if (!(feeUsd > 0)) return setError('La comisión calculada es cero. Revisa la regla o desactívala.');
      if (!(feeDestAmount > 0)) return setError('La comisión es demasiado pequeña para abonarla en la cuenta destino.');
      feeDraft = {
        ruleId: feeRule.id,
        label: `Comisión · ${feeRule.name}`,
        amountUsd: feeUsd,
        destinationSourceId: feeRule.destinationSourceId,
      };
    }

    const draft: TxnDraft = {
      type,
      date: dateIso,
      title: finalTitle,
      categoryId: finalCategory,
      note: note.trim() || undefined,
      movements,
      fee: feeDraft,
    };
    saveTxn(editId, draft);
    void hapticTap();
    const label = type === 'expense' ? 'Gasto' : type === 'income' ? 'Ingreso' : 'Transferencia';
    toast(
      editId
        ? 'Cambios guardados.'
        : type === 'transfer'
        ? 'Transferencia registrada.'
        : `${label} registrado.`,
      'success',
    );
    close();
  };

  const accountCount = sources.length;

  return (
    <Sheet
      open={sheet.open}
      onClose={close}
      title={editId ? 'Editar movimiento' : 'Nuevo movimiento'}
      subtitle={
        editId
          ? 'Los cambios se reflejan al instante en tus saldos.'
          : 'Se guarda en USD y se muestra en la moneda que elijas.'
      }
      footer={
        accountCount > 0 ? (
          <button type="submit" form="txn-form" className="btn btn--primary btn--full btn--lg">
            {editId ? 'Guardar cambios' : SUBMIT_LABEL[type]}
          </button>
        ) : undefined
      }
    >
      {accountCount === 0 ? (
        <div className="form-empty">
          <span className="form-empty__icon"><Landmark size={22} /></span>
          <h4>Primero agrega una cuenta o tarjeta</h4>
          <p>Los movimientos necesitan una cuenta de origen o destino. Puedes crearla en segundos.</p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              close();
              navigate('/cuentas');
            }}
          >
            Ir a cuentas
          </button>
        </div>
      ) : (
        <form id="txn-form" className="form" onSubmit={handleSubmit} noValidate>
          <Segmented options={TYPE_OPTIONS} value={type} onChange={handleTypeChange} ariaLabel="Tipo de movimiento" className="segmented--full" />

          {type === 'fee' ? (
            <>
              <label className="field">
                <span className="field__label">Regla de comisión</span>
                <div className="select-wrap">
                  <select
                    className="field__select"
                    value={ruleId}
                    onChange={(e) => {
                      setRuleId(e.target.value);
                      setError('');
                    }}
                  >
                    <option value="">Elige una regla…</option>
                    {usableRules.map((r) => (
                      <option key={r.id} value={r.id} disabled={!r.active}>
                        {r.name} · {num(r.percent, 2)}%{r.fixed > 0 ? ` + ${fmt(r.fixed, r.fixedCurrency)}` : ''}{r.active ? '' : ' (inactiva)'}
                      </option>
                    ))}
                  </select>
                </div>
                {usableRules.length === 0 && (
                  <span className="field__hint field__hint--warn">
                    No tienes reglas con cuenta destino. Créalas en la sección Comisiones.
                  </span>
                )}
              </label>

              <label className="field">
                <span className="field__label">Monto base (USD)</span>
                <div className="amount-input">
                  <span className="amount-input__cur">$</span>
                  <input
                    className="amount-input__field"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0,00"
                    value={baseStr}
                    onChange={(e) => {
                      setBaseStr(e.target.value);
                      setError('');
                    }}
                    aria-label="Monto base en dólares"
                  />
                  <span className="amount-input__suffix">USD</span>
                </div>
              </label>

              <div className="fee-preview">
                <div className="fee-preview__row">
                  <span>Comisión a cobrar</span>
                  <strong>{fmtUsd(feeOnlyUsd, display, fx)}</strong>
                </div>
                {selectedRuleDest && (
                  <p className="fee-preview__detail">
                    Se abona en <strong>{selectedRuleDest.name}</strong>
                    {selectedRuleDest.currency !== 'USD' ? ` como ${fmt(feeOnlyDestAmount, selectedRuleDest.currency)}` : ''}
                    {baseUsd > 0 && (
                      <>
                        {' · '}
                        {renderInline(fmtTriple(db, feeOnlyUsd))}
                      </>
                    )}
                  </p>
                )}
              </div>

              <label className="field">
                <span className="field__label">Concepto <em>(opcional)</em></span>
                <input
                  className="field__input"
                  type="text"
                  maxLength={70}
                  placeholder={selectedRule ? `Comisión · ${selectedRule.name}` : 'Comisión cobrada'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              <div className="field">
                <span className="field__label">{type === 'transfer' ? 'Monto a enviar' : 'Monto'}</span>
                <div className="amount-input">
                  <span className="amount-input__cur">{source ? (source.currency === 'USD' ? '$' : source.currency === 'VES' ? 'Bs' : source.currency === 'EUR' ? '€' : 'USDT') : '$'}</span>
                  <input
                    className="amount-input__field"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0,00"
                    value={amountStr}
                    onChange={(e) => {
                      setAmountStr(e.target.value);
                      setError('');
                    }}
                    aria-label="Monto"
                  />
                  <span className="amount-input__suffix">{source?.currency ?? 'USD'}</span>
                </div>
                {source && amount > 0 && (
                  <span className="field__hint">
                    {renderInline(fmtTriple(db, feeBaseUsd))}
                  </span>
                )}
              </div>

              {type !== 'transfer' && (
                <label className="field">
                  <span className="field__label">Categoría</span>
                  <div className="select-wrap">
                    <select className="field__select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                      {cats.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                </label>
              )}

              <SourceSelect
                label={type === 'transfer' ? 'Desde' : type === 'expense' ? 'Pagar con' : 'Recibir en'}
                value={sourceId}
                onChange={(id) => {
                  setSourceId(id);
                  setError('');
                }}
                sources={sources}
                profiles={profiles}
                placeholder="Elige cuenta o tarjeta…"
              />

              {source && type !== 'transfer' && (
                <div className="source-chip">
                  <span className="source-chip__dot" style={{ background: sourceColor(source) }} />
                  <Avatar profile={profiles.find((p) => p.id === source.profileId) ?? { name: '—', color: '#8A8578' }} size={22} />
                  <span className="source-chip__name">{source.name}</span>
                  <span className="source-chip__meta">{sourceKindLabel(source)}</span>
                </div>
              )}

              {type === 'transfer' && (
                <>
                  <SourceSelect
                    label="Hacia"
                    value={toSourceId}
                    onChange={handleToChange}
                    sources={sources}
                    profiles={profiles}
                    placeholder="Elige cuenta o tarjeta destino…"
                    excludeId={sourceId}
                  />
                  {source && dest && amount > 0 && (
                    <div className="transfer-preview">
                      <div className="transfer-preview__row">
                        <span>{dest.name} recibe</span>
                        <strong>{sameCurrency ? fmt(amount, dest.currency) : fmt(transferReceive, dest.currency)}</strong>
                      </div>
                      {!sameCurrency && (
                        <p className="transfer-preview__detail">
                          {fmt(amount, source.currency)} → {fmt(transferReceive, dest.currency)} · tasa {num(convertBetween(amount, source.currency, dest.currency, fx) / amount, 2)} {dest.currency} por {source.currency}
                          <br />
                          Conversión valorada a {fx.valuation === 'binance' ? 'Binance P2P' : 'BCV'} ({num(usdPerUnit('VES', fx) ? 1 / usdPerUnit('VES', fx) : 0, 2)} Bs/USD).
                        </p>
                      )}
                    </div>
                  )}
                  {activeSourceList.length === 0 && (
                    <p className="field__hint field__hint--warn">
                      Necesitas al menos dos cuentas o tarjetas para transferir. Crea otra en Cuentas.
                    </p>
                  )}
                </>
              )}

              {applyFee && (
                <div className="fee-box">
                  <div className="fee-box__head">
                    <span className="fee-box__title"><HandCoins size={15} /> Comisión por aplicar</span>
                  </div>
                  <div className="select-wrap">
                    <select
                      className="field__select"
                      value={feeRuleId}
                      onChange={(e) => {
                        setFeeRuleId(e.target.value);
                        setError('');
                      }}
                      aria-label="Regla de comisión"
                    >
                      <option value="">Elige una regla…</option>
                      {feeOptions.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} · {num(r.percent, 2)}%{r.fixed > 0 ? ` + ${fmt(r.fixed, r.fixedCurrency)}` : ''}{r.active ? '' : ' (inactiva)'}
                        </option>
                      ))}
                    </select>
                  </div>
                  {feeRule && feeDest && amount > 0 ? (
                    <p className="fee-box__preview">
                      Comisión: <strong>{fmtUsd(feeUsd, display, fx)}</strong> → {feeDest.name}
                      {feeDest.currency !== 'USD' ? ` (${fmt(feeDestAmount, feeDest.currency)})` : ''}
                    </p>
                  ) : (
                    <p className="fee-box__preview fee-box__preview--muted">
                      {usableRules.filter((r) => r.active).length === 0
                        ? 'No hay reglas activas. Créalas en Comisiones.'
                        : 'Elige una regla y escribe el monto para ver la comisión.'}
                    </p>
                  )}
                </div>
              )}

              <div className="field">
                <span className="field__label">Concepto <em>(opcional)</em></span>
                <input
                  className="field__input"
                  type="text"
                  maxLength={70}
                  placeholder={
                    type === 'expense'
                      ? selectedCategory?.name || 'Ej. Almuerzo, mercado, servicios…'
                      : type === 'income'
                        ? selectedCategory?.name || 'Ej. Salario, venta, remesa…'
                        : 'Ej. Recarga Binance, ahorro…'
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="form-grid">
            <label className="field">
              <span className="field__label">Fecha</span>
              <input
                className="field__input"
                type="date"
                value={dateStr}
                max="2099-12-31"
                onChange={(e) => setDateStr(e.target.value || toDateInput(new Date()))}
              />
            </label>
            {type !== 'fee' && (
              <label className="field field--switch">
                <span className="field__label">Comisión</span>
                <button
                  type="button"
                  className={`toggle-card ${applyFee ? 'is-on' : ''}`}
                  onClick={() => {
                    const next = !applyFee;
                    setApplyFee(next);
                    if (next && !feeRuleId) {
                      const first = usableRules.find((r) => r.active);
                      setFeeRuleId(first?.id ?? '');
                    }
                    setError('');
                  }}
                  aria-pressed={applyFee}
                >
                  <HandCoins size={15} />
                  <span>{applyFee ? 'Aplicar comisión' : 'Sin comisión'}</span>
                  <i className="toggle-card__dot" />
                </button>
              </label>
            )}
          </div>

          <label className="field">
            <span className="field__label">Nota <em>(opcional)</em></span>
            <textarea
              className="field__input field__textarea"
              rows={2}
              maxLength={220}
              placeholder="Detalle, referencia o número de operación…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>

          {error && (
            <p className="form-error" role="alert">
              <Info size={15} /> {error}
            </p>
          )}
          {sources.length === 0 && (
            <p className="form-error"><Wallet size={15} /> No hay cuentas activas.</p>
          )}
        </form>
      )}
    </Sheet>
  );
}
