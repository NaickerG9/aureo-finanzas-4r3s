import type { Category } from '../lib/types';
import { DynamicIcon } from './DynamicIcon';

export function CategoryBadge({
  category,
  size = 38,
  iconSize,
}: {
  category?: Pick<Category, 'icon' | 'color' | 'name'>;
  size?: number;
  iconSize?: number;
}) {
  const color = category?.color ?? '#8A8578';
  return (
    <span
      className="cat-badge"
      style={{
        width: size,
        height: size,
        color,
        background: `color-mix(in oklab, ${color} 15%, var(--surface))`,
      }}
      aria-hidden="true"
    >
      <DynamicIcon name={category?.icon ?? 'shapes'} size={iconSize ?? Math.round(size * 0.48)} />
    </span>
  );
}
