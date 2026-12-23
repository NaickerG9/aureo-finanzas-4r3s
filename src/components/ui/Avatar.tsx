import type { Profile } from '../../lib/types';
import { cx, initials } from '../../lib/utils';

export function Avatar({
  profile,
  size = 40,
  className,
  ring = false,
}: {
  profile: Pick<Profile, 'name' | 'color' | 'emoji'>;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  const emoji = profile.emoji?.trim();
  return (
    <span
      className={cx('avatar', ring && 'avatar--ring', className)}
      style={{
        width: size,
        height: size,
        fontSize: size * (emoji ? 0.46 : 0.34),
        color: profile.color,
        background: `color-mix(in oklab, ${profile.color} 16%, var(--surface))`,
        borderColor: `color-mix(in oklab, ${profile.color} 34%, transparent)`,
      }}
      aria-hidden="true"
    >
      {emoji || initials(profile.name)}
    </span>
  );
}
