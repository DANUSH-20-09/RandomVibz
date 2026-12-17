import { forwardRef, ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from './tokens';

export type GlassButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type GlassButtonSize = 'sm' | 'md' | 'lg';

export interface GlassButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: GlassButtonVariant;
  size?: GlassButtonSize;
  isLoading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const VARIANT_STYLES: Record<GlassButtonVariant, string> = {
  primary:
    'bg-gradient-to-b from-accent-500 to-accent-600 text-white shadow-accent-soft hover:from-accent-600 hover:to-accent-700 hover:-translate-y-0.5 active:translate-y-0',
  secondary:
    'bg-white/80 dark:bg-slate-800/80 backdrop-blur-md text-ink border border-white/85 dark:border-white/15 shadow-glass-sm hover:bg-white dark:hover:bg-slate-800 hover:border-accent-300 dark:hover:border-accent-400/50 hover:-translate-y-0.5 active:translate-y-0',
  outline:
    'bg-cream/85 dark:bg-slate-800/75 backdrop-blur-md text-ink border border-white/85 dark:border-white/15 shadow-glass-sm hover:bg-white dark:hover:bg-slate-800 hover:border-accent-400 active:scale-[0.99]',
  ghost:
    'bg-transparent text-ink-secondary hover:bg-white/65 dark:hover:bg-slate-800/65 hover:text-ink active:scale-[0.99]',
  danger:
    'bg-red-50/95 dark:bg-rose-950/75 text-red-700 dark:text-rose-200 border border-red-200 dark:border-rose-500/35 hover:bg-red-100 dark:hover:bg-rose-900/75 active:scale-[0.99]',
};

const SIZE_STYLES: Record<GlassButtonSize, string> = {
  sm: 'px-3.5 py-2 text-xs rounded-xl min-h-[36px]',
  md: 'px-5 py-2.5 text-sm rounded-2xl min-h-[44px]',
  lg: 'px-7 py-3.5 text-base rounded-2xl min-h-[50px]',
};

/**
 * Tactile glassmorphic action button with accessible focus ring and loading spinner.
 */
export const GlassButton = forwardRef<HTMLButtonElement, GlassButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      isLoading = false,
      leftIcon,
      rightIcon,
      fullWidth = false,
      disabled,
      className,
      children,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const isDisabled = Boolean(disabled || isLoading);

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={isLoading || undefined}
        className={cn(
          'inline-flex items-center justify-center gap-2 font-medium transition-all duration-200 select-none',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:ring-offset-cement',
          'disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none',
          VARIANT_STYLES[variant],
          SIZE_STYLES[size],
          fullWidth && 'w-full',
          className
        )}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
        ) : (
          leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>
        )}
        <span>{children}</span>
        {!isLoading && rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
      </button>
    );
  }
);

GlassButton.displayName = 'GlassButton';
