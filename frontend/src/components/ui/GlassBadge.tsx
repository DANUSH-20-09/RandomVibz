import { HTMLAttributes } from 'react';
import { cn } from './tokens';

export type GlassBadgeTone = 'neutral' | 'accent' | 'cream' | 'success' | 'warning' | 'danger';

export interface GlassBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: GlassBadgeTone;
  dot?: boolean;
  pulseDot?: boolean;
}

const TONE_CLASSES: Record<GlassBadgeTone, string> = {
  neutral: 'bg-white/80 dark:bg-slate-800/80 text-ink border-white/85 dark:border-white/15 shadow-glass-sm',
  accent: 'bg-accent-50/90 dark:bg-accent-500/20 text-accent-700 dark:text-accent-200 border-accent-200/80 dark:border-accent-400/30 shadow-glass-sm',
  cream: 'bg-cream/90 dark:bg-slate-800/80 text-ink border-white/85 dark:border-white/15 shadow-glass-sm',
  success: 'bg-emerald-50/95 dark:bg-emerald-950/75 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  warning: 'bg-amber-50/95 dark:bg-amber-950/75 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  danger: 'bg-red-50/95 dark:bg-rose-950/75 text-red-700 dark:text-rose-300 border-red-200 dark:border-rose-500/30',
};

const DOT_CLASSES: Record<GlassBadgeTone, string> = {
  neutral: 'bg-ink-secondary',
  accent: 'bg-accent-500',
  cream: 'bg-ink',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-red-500',
};

export function GlassBadge({
  tone = 'neutral',
  dot = false,
  pulseDot = false,
  className,
  children,
  ...props
}: GlassBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border backdrop-blur-md shadow-sm',
        TONE_CLASSES[tone],
        className
      )}
      {...props}
    >
      {dot && (
        <span className="relative flex h-2 w-2" aria-hidden="true">
          {pulseDot && (
            <span className={cn('animate-ping absolute inline-flex h-full w-full rounded-full opacity-75', DOT_CLASSES[tone])} />
          )}
          <span className={cn('relative inline-flex rounded-full h-2 w-2', DOT_CLASSES[tone])} />
        </span>
      )}
      {children}
    </span>
  );
}
