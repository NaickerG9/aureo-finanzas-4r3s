import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

export function EmptyState({
  icon,
  title,
  text,
  action,
  compact = false,
}: {
  icon: ReactNode;
  title: string;
  text?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <motion.div
      className={`empty ${compact ? 'empty--compact' : ''}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="empty__orb" aria-hidden="true">
        {icon}
      </div>
      <h4 className="empty__title">{title}</h4>
      {text && <p className="empty__text">{text}</p>}
      {action && <div className="empty__action">{action}</div>}
    </motion.div>
  );
}
