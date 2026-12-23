import { useEffect, useState, type FormEvent } from 'react';
import { Save, Trash2, TriangleAlert } from 'lucide-react';
import { Sheet } from './ui/Sheet';
import { Avatar } from './ui/Avatar';
import { useStore } from '../store/useStore';
import { useUi } from '../store/useUi';
import { PROFILE_COLORS } from '../lib/defaults';
import { cx } from '../lib/utils';

/** Hoja para crear o editar un perfil (persona o negocio). */
export function ProfileFormSheet({
  open,
  editId,
  onClose,
  onDeleted,
}: {
  open: boolean;
  editId?: string | null;
  onClose: () => void;
  onDeleted?: (id: string) => void;
}) {
  const profiles = useStore((s) => s.profiles);
  const accounts = useStore((s) => s.accounts);
  const cards = useStore((s) => s.cards);
  const saveProfile = useStore((s) => s.saveProfile);
  const deleteProfile = useStore((s) => s.deleteProfile);
  const toast = useUi((s) => s.toast);

  const [name, setName] = useState('');
  const [color, setColor] = useState(PROFILE_COLORS[1]);
  const [emoji, setEmoji] = useState('');
  const [relation, setRelation] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirming(false);
    const p = editId ? profiles.find((x) => x.id === editId) : undefined;
    if (p) {
      setName(p.name);
      setColor(p.color);
      setEmoji(p.emoji ?? '');
      setRelation(p.relation ?? '');
    } else {
      setName('');
      const used = new Set(profiles.map((x) => x.color));
      setColor(PROFILE_COLORS.find((c) => !used.has(c)) ?? PROFILE_COLORS[profiles.length % PROFILE_COLORS.length]);
      setEmoji('');
      setRelation('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editId]);

  const existing = editId ? profiles.find((p) => p.id === editId) : undefined;
  const sourceCount = editId ? [...accounts, ...cards].filter((s) => s.profileId === editId && !s.archived).length : 0;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Escribe un nombre para el perfil.');
    const dup = profiles.some((p) => p.id !== editId && p.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (dup) return setError('Ya existe un perfil con ese nombre.');
    saveProfile({ name: name.trim(), color, emoji: emoji.trim() || undefined, relation: relation.trim() || undefined }, editId ?? undefined);
    toast(editId ? 'Perfil actualizado.' : 'Perfil creado.', 'success');
    onClose();
  };

  const handleDelete = () => {
    if (!editId) return;
    const res = deleteProfile(editId);
    if (!res.ok) {
      setError(res.reason ?? 'No se pudo eliminar el perfil.');
      setConfirming(false);
      return;
    }
    toast('Perfil eliminado.', 'success');
    onDeleted?.(editId);
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editId ? 'Editar perfil' : 'Nuevo perfil'}
      subtitle="Cada perfil agrupa sus propias cuentas y tarjetas con un saldo consolidado."
      footer={
        confirming ? (
          <div className="confirm-box">
            <div className="confirm-box__text">
              <TriangleAlert size={17} />
              <span>¿Eliminar el perfil «{existing?.name}»? Solo es posible si no tiene cuentas ni tarjetas.</span>
            </div>
            <div className="confirm-box__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setConfirming(false)}>Cancelar</button>
              <button type="button" className="btn btn--danger" onClick={handleDelete}>Sí, eliminar</button>
            </div>
          </div>
        ) : (
          <div className="sheet-actions">
            {editId && profiles.length > 1 && (
              <button type="button" className="btn btn--ghost btn--danger-text" onClick={() => setConfirming(true)}>
                <Trash2 size={16} /> Eliminar
              </button>
            )}
            <button type="submit" form="profile-form" className="btn btn--primary btn--grow">
              <Save size={16} /> {editId ? 'Guardar cambios' : 'Crear perfil'}
            </button>
          </div>
        )
      }
    >
      <form id="profile-form" className="form" onSubmit={handleSubmit} noValidate>
        <div className="profile-preview">
          <Avatar profile={{ name: name || 'Perfil', color, emoji }} size={58} ring />
          <div>
            <strong>{name || 'Nombre del perfil'}</strong>
            <span>{relation || 'Persona o negocio'}</span>
          </div>
        </div>

        <label className="field">
          <span className="field__label">Nombre</span>
          <input
            className="field__input field__input--xl"
            value={name}
            onChange={(e) => { setName(e.target.value); setError(''); }}
            placeholder="Ej. Luis, Nai, Negocio 4R3S…"
            maxLength={28}
            autoFocus
          />
        </label>

        <label className="field">
          <span className="field__label">Relación o etiqueta <em>(opcional)</em></span>
          <input
            className="field__input"
            value={relation}
            onChange={(e) => setRelation(e.target.value)}
            placeholder="Principal, Familia, Negocio, Socio…"
            maxLength={24}
          />
        </label>

        <div className="field">
          <span className="field__label">Color</span>
          <div className="color-picker">
            {PROFILE_COLORS.map((c) => (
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
          <span className="field__label">Símbolo o emoji <em>(opcional)</em></span>
          <input
            className="field__input"
            value={emoji}
            onChange={(e) => setEmoji(e.target.value.slice(0, 4))}
            placeholder="✦  ❋  ◆  🏠  💼"
            maxLength={4}
          />
          <span className="field__hint">Si lo dejas vacío usamos las iniciales del nombre. Puedes usar un emoji o un signo como ✦.</span>
        </label>

        {existing && (
          <div className="profile-note">
            {sourceCount > 0
              ? `Este perfil tiene ${sourceCount} ${sourceCount === 1 ? 'fuente activa' : 'fuentes activas'}. Para eliminarlo, primero mueve o elimina sus cuentas y tarjetas.`
              : 'Este perfil no tiene cuentas ni tarjetas activas, así que puedes eliminarlo si lo necesitas.'}
          </div>
        )}

        {error && <p className="form-error" role="alert"><TriangleAlert size={15} /> {error}</p>}
      </form>
    </Sheet>
  );
}
