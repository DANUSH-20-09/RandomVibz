import { lazy, Suspense, useEffect, useState } from 'react';
import { cn } from './tokens';

const AmbientGlassScene = lazy(() => import('./AmbientGlassScene'));

export interface LazyAmbientGlassSceneProps {
  variant?: 'hero' | 'matching';
  className?: string;
  disableOnMobile?: boolean;
}

function CssGlassBackdrop({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      data-testid="ambient-glass-fallback"
      className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}
    >
      <div className="absolute -top-24 -left-20 h-72 w-72 rounded-full bg-cream/90 blur-3xl animate-float-slow" />
      <div className="absolute top-1/4 -right-16 h-80 w-80 rounded-full bg-accent-200/45 blur-3xl animate-float" />
      <div className="absolute bottom-4 left-1/3 h-64 w-64 rounded-full bg-white/75 blur-3xl" />
    </div>
  );
}

function shouldEnable3D(disableOnMobile: boolean): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  if (disableOnMobile && window.innerWidth < 768) return false;
  return true;
}

/**
 * Lazy-loaded Three.js glass background that defers WebGL loading on small viewports
 * and falls back cleanly to lightweight CSS glass orbs.
 */
export function LazyAmbientGlassScene({
  variant = 'hero',
  className,
  disableOnMobile = true,
}: LazyAmbientGlassSceneProps) {
  const [shouldRender3D, setShouldRender3D] = useState(() => shouldEnable3D(disableOnMobile));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setShouldRender3D(shouldEnable3D(disableOnMobile));
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [disableOnMobile]);

  if (!shouldRender3D) {
    return <CssGlassBackdrop className={className} />;
  }

  return (
    <Suspense fallback={<CssGlassBackdrop className={className} />}>
      <AmbientGlassScene variant={variant} className={className} />
    </Suspense>
  );
}
