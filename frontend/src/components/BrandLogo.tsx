import { useId } from 'react';
import { Link } from 'react-router-dom';
import { cn } from './ui/tokens';

interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className = 'w-6 h-6' }: BrandMarkProps) {
  const gradId = useId();

  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1="12" y1="16" x2="50" y2="28">
          <stop offset="0%" stopColor="#0044FF" />
          <stop offset="32%" stopColor="#2A46F5" />
          <stop offset="56%" stopColor="#E61965" />
          <stop offset="78%" stopColor="#0AB85E" />
          <stop offset="100%" stopColor="#00C853" />
        </linearGradient>
      </defs>
      <path
        d="M 12 43 V 10 H 28 A 10 9.5 0 0 1 28 29 H 20 L 36 54 L 53 18"
        stroke={`url(#${gradId})`}
        strokeWidth="4.6"
        strokeLinecap="butt"
        strokeLinejoin="miter"
        strokeMiterlimit="10"
      />
    </svg>
  );
}

interface BrandLogoProps {
  className?: string;
  compact?: boolean;
}

export function BrandLogo({ className, compact = false }: BrandLogoProps) {
  return (
    <Link
      to="/"
      className={cn(
        'inline-flex items-center gap-2.5 font-display font-bold tracking-tight text-ink hover:opacity-90 transition-opacity',
        className
      )}
      aria-label="RandomVibz Home"
    >
      <span className="relative flex h-9 w-9 items-center justify-center rounded-2xl bg-white/95 dark:bg-slate-900/90 border border-white/90 dark:border-white/15 shadow-glass-sm">
        <BrandMark className="w-6 h-6" />
      </span>
      {!compact && (
        <span className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0B0D1E] dark:text-[#f8fafc]">
          Random<span className="text-[#0B0D1E] dark:text-[#f8fafc]">Vibz</span>
        </span>
      )}
    </Link>
  );
}
