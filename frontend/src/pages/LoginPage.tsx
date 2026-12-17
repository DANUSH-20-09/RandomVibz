import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock } from 'lucide-react';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { EmailAuthForm } from '../components/EmailAuthForm';
import { BrandLogo } from '../components/BrandLogo';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');

  const returnTo =
    (location.state as { from?: string } | null)?.from || '/dashboard';

  return (
    <PageTransition className="py-8 sm:py-14">
      <div className="max-w-md mx-auto">
        <GlassCard variant="elevated" padding="lg" className="space-y-5 text-center">
          <div className="flex justify-center">
            <BrandLogo />
          </div>

          <div className="space-y-1.5">
            <GlassBadge tone="cream" className="mx-auto">
              Mail ID &amp; Google Account
            </GlassBadge>
            <h1 className="font-display text-3xl font-bold text-ink">Sign in to RandomVibz</h1>
            <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
              Sign in with your Email ID to activate RandomVibz Plus passes, manage your Dashboard, or connect via Google.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-rose-950/75 border border-red-200 dark:border-rose-500/35 text-xs text-red-700 dark:text-rose-200 text-left">
              {error}
            </div>
          )}

          <EmailAuthForm
            initialMode="login"
            onSuccess={() => navigate(returnTo)}
            onError={(msg) => setError(msg)}
          />

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
              <span className="px-3 rounded-full bg-cream dark:bg-slate-800 text-ink-muted">
                Or use Google
              </span>
            </div>
          </div>

          <GoogleSignInButton
            mode="signin"
            onSuccess={() => navigate(returnTo)}
            onError={(msg) => setError(msg)}
          />

          <div className="rounded-2xl bg-cream/95 dark:bg-slate-800/80 border border-white/85 dark:border-white/15 shadow-glass-sm p-3.5 text-left space-y-1.5 text-xs text-ink-secondary">
            <div className="flex items-center gap-2 font-medium text-ink">
              <ShieldCheck className="w-4 h-4 text-accent-600 dark:text-indigo-300 shrink-0" />
              <span>Why verify an Email ID for Plus?</span>
            </div>
            <p className="leading-relaxed">
              Linking your Email ID keeps your 1-hour to 1-year Plus passes, payment receipts, and display name saved across devices.
            </p>
          </div>

          <div className="pt-2 border-t border-border text-xs text-ink-secondary flex flex-col gap-2">
            <p>
              Want anonymous chat?{' '}
              <Link to="/match" className="font-semibold text-accent-700 dark:text-accent-300 hover:underline">
                Start without login →
              </Link>
            </p>
            <p className="inline-flex items-center justify-center gap-1.5 text-[11px]">
              <Lock className="w-3.5 h-3.5" />
              18+ Adults Only &middot;{' '}
              <Link to="/terms" className="underline">Terms</Link>.
            </p>
          </div>
        </GlassCard>
      </div>
    </PageTransition>
  );
}
