import { AlertCircle, RefreshCw, Home } from 'lucide-react';
import { GlassCard } from './GlassCard';
import { GlassButton } from './GlassButton';
import { cn } from './tokens';

export interface ErrorViewProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  homeHref?: string;
  fullScreen?: boolean;
  className?: string;
}

/**
 * Friendly frosted white glass error card with optional retry and home navigation.
 */
export function ErrorView({
  title = 'Something went wrong',
  message = 'We could not complete your request right now. Please try again in a moment.',
  onRetry,
  retryLabel = 'Try again',
  homeHref = '/',
  fullScreen = false,
  className,
}: ErrorViewProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-center justify-center px-4',
        fullScreen ? 'min-h-screen bg-cement bg-studio-canvas' : 'py-14 w-full',
        className
      )}
    >
      <GlassCard variant="elevated" padding="lg" className="max-w-md w-full text-center">
        <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center">
          <AlertCircle className="w-6 h-6 text-red-600" aria-hidden="true" />
        </div>
        <h2 className="font-display text-xl font-semibold text-ink">{title}</h2>
        <p className="mt-2 text-sm text-ink-secondary leading-relaxed">{message}</p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {onRetry && (
            <GlassButton variant="primary" size="md" onClick={onRetry} leftIcon={<RefreshCw className="w-4 h-4" />}>
              {retryLabel}
            </GlassButton>
          )}
          {homeHref && (
            <a href={homeHref} className="btn-secondary px-5 py-2.5 text-sm min-h-[44px]">
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>Return Home</span>
            </a>
          )}
        </div>
      </GlassCard>
    </div>
  );
}
