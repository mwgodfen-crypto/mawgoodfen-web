import { cn } from '@/lib/cn';
import { iconCodes, mirroredIcons } from '@/lib/icon-map';

export type IconName = keyof typeof iconCodes;
export type Tone = 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const flips = new Set<string>([...mirroredIcons, 'arrowForward', 'chevronForward', 'send', 'reply', 'logout', 'login', 'undo']);

export function Icon({ name, size = 20, className, label }: { name: IconName; size?: number; className?: string; label?: string }) {
  return (
    <span
      className={cn('fen-icon', className)}
      style={{ fontSize: size, width: size, height: size }}
      data-icon={name}
      data-flip={flips.has(name) || undefined}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {String.fromCodePoint(iconCodes[name])}
    </span>
  );
}

export const toneClass: Record<Tone, string> = {
  brand: 'bg-accent-soft text-primary',
  success: 'bg-success-bg text-success',
  warning: 'bg-warning-bg text-warning',
  danger: 'bg-danger-bg text-danger',
  info: 'bg-info-bg text-info',
  neutral: 'bg-raised text-neutral',
};

/** The rounded square behind an icon: one quiet colour, unless a tone says how something stands. */
export function IconTile({ name, size = 40, tone, className }: { name: IconName; size?: number; tone?: Tone; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('grid flex-none place-items-center', tone ? toneClass[tone] : 'bg-sunken text-text', className)}
      style={{ width: size, height: size, borderRadius: size * 0.3 }}
    >
      <Icon name={name} size={size * 0.52} />
    </span>
  );
}
