import { motion } from 'framer-motion';
import { cx } from '../../lib/utils';

interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
}

export function Switch({ checked, onChange, label, disabled, size = 'md' }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx('switch', checked && 'is-on', `switch--${size}`)}
    >
      <motion.span
        className="switch__thumb"
        layout
        transition={{ type: 'spring', stiffness: 620, damping: 36 }}
      />
    </button>
  );
}
