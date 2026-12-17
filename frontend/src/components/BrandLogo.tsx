import { Link } from 'react-router-dom';
import { cn } from './ui/tokens';

interface BrandLogoProps {
  className?: string;
  compact?: boolean;
}

export function BrandLogo({ className, compact = false }: BrandLogoProps) {
  return (
    <Link
      to="/"
      className={cn(
        'inline-flex items-center gap-2.5 font-display font-bold tracking-tight text-ink hover:opacity-85 transition-opacity',
        className
      )}
      aria-label="RandomVibz Home"
    >
      <span className="relative flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-white via-cream to-accent-100 dark:from-slate-800 dark:via-slate-800 dark:to-slate-900 border border-white/90 dark:border-white/15 shadow-glass-sm">
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4.5 8.5A4 4 0 018.5 4.5h7a4 4 0 014 4v5a4 4 0 01-4 4h-3.6L8 20.5v-3H8.5a4 4 0 01-4-4v-5z"
            stroke="#8B79D9"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <circle cx="9.75" cy="11" r="1.25" className="fill-ink" />
          <circle cx="14.25" cy="11" r="1.25" fill="#8B79D9" />
        </svg>
      </span>
      {!compact && (
        <span className="text-lg sm:text-xl font-bold text-ink">
          Random<span className="text-accent-600 dark:text-accent-400">Vibz</span>
        </span>
      )}
    </Link>
  );
}
