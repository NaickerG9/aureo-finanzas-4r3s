import { useId, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cx } from '../../lib/utils';

interface SegmentedProps<T extends string> {
  options: { id: T; label: ReactNode; icon?: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  className?: string;
  tone?: 'default' | 'onDark';
}

/** Control segmentado con indicador animado (layoutId). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  className,
  tone = 'default',
}: SegmentedProps<T>) {
  const groupId = useId();
  return (
    <div
      className={cx('segmented', `segmented--${size}`, tone === 'onDark' && 'segmented--on-dark', className)}
      role="tablist"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            className={cx('segmented__btn', active && 'is-active')}
            onClick={() => onChange(opt.id)}
          >
            {active && (
              <motion.span
                layoutId={`seg-thumb-${groupId}`}
                className="segmented__thumb"
                transition={{ type: 'spring', stiffness: 520, damping: 38 }}
              />
            )}
            <span className="segmented__label">
              {opt.icon}
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
