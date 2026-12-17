import { Loader2 } from 'lucide-react';
import { GlassCard } from './GlassCard';
import { cn } from './tokens';

export interface LoadingViewProps {
  label?: string;
  sublabel?: string;
  fullScreen?: boolean;
  className?: string;
}

/**
 * Light frosted glass loading indicator used across route guards, Suspense, and data fetches.
 */
export function LoadingView({
  label = 'Loading RandomVibz…',
  sublabel,
  fullScreen = false,
  className,
}: LoadingViewProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-center justify-center px-4',
        fullScreen ? 'min-h-screen bg-cement bg-studio-canvas' : 'py-16 w-full',
        className
      )}
    >
      <GlassCard variant="elevated" padding="lg" className="max-w-sm w-full text-center">
        <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-accent-50 dark:bg-white/10 border border-accent-200/80 dark:border-white/15 flex items-center justify-center shadow-glass-sm">
          <Loader2 className="w-6 h-6 text-accent-600 dark:text-indigo-300 animate-spin" aria-hidden="true" />
        </div>
        <p className="font-display font-semibold text-base text-ink">{label}</p>
        {sublabel && <p className="mt-1.5 text-sm text-ink-secondary">{sublabel}</p>}
      </GlassCard>
    </div>
  );
}
