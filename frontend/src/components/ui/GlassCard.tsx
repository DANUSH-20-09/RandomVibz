import { forwardRef, HTMLAttributes, useState, useCallback } from 'react';
import { cn } from './tokens';

export type GlassCardVariant = 'default' | 'elevated' | 'cream' | 'subtle';

export interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: GlassCardVariant;
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const VARIANT_CLASSES: Record<GlassCardVariant, string> = {
  default: 'glass',
  elevated: 'glass-strong',
  cream: 'glass-cream',
  subtle: 'bg-cream/85 dark:bg-slate-800/75 backdrop-blur-md border border-white/80 dark:border-white/15 shadow-glass-sm',
};

const PADDING_CLASSES: Record<NonNullable<GlassCardProps['padding']>, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8 sm:p-10',
};

/**
 * Translucent white / cream 3D glass card surface with optional subtle pointer tilt.
 */
export const GlassCard = forwardRef<HTMLDivElement, GlassCardProps>(
  ({ variant = 'default', interactive = false, padding = 'md', className, style, children, onMouseMove, onMouseLeave, ...props }, ref) => {
    const [tilt, setTilt] = useState<{ rx: number; ry: number } | null>(null);

    const handleMouseMove = useCallback(
      (e: React.MouseEvent<HTMLDivElement>) => {
        onMouseMove?.(e);
        if (!interactive) return;
        if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
          return;
        }
        const rect = e.currentTarget.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        setTilt({ rx: -(y * 4), ry: x * 4 });
      },
      [interactive, onMouseMove]
    );

    const handleMouseLeave = useCallback(
      (e: React.MouseEvent<HTMLDivElement>) => {
        onMouseLeave?.(e);
        if (tilt) setTilt(null);
      },
      [tilt, onMouseLeave]
    );

    return (
      <div
        ref={ref}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          ...style,
          transform: tilt
            ? `perspective(900px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateY(-2px)`
            : style?.transform,
        }}
        className={cn(
          'rounded-3xl text-ink relative overflow-hidden',
          VARIANT_CLASSES[variant],
          PADDING_CLASSES[padding],
          interactive && 'glass-card-3d hover:shadow-glass-hover hover:border-accent-300/60',
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);

GlassCard.displayName = 'GlassCard';
