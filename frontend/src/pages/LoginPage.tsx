import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock } from 'lucide-react';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { BrandLogo } from '../components/BrandLogo';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

export function LoginPage() {
  const navigate = useNavigate();
  const [error, setError] = useState('');

  return (
    <PageTransition className="py-10 sm:py-16">
      <div className="max-w-md mx-auto">
        <GlassCard variant="elevated" padding="lg" className="space-y-6 text-center">
          <div className="flex justify-center">
            <BrandLogo />
          </div>

          <div className="space-y-2">
            <GlassBadge tone="cream" className="mx-auto">
              Google-Only Authentication
            </GlassBadge>
            <h1 className="font-display text-3xl font-bold text-ink">Welcome back</h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Sign in with your Google account to resume one-to-one video calling and real-time text chat.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-rose-950/75 border border-red-200 dark:border-rose-500/35 text-xs text-red-700 dark:text-rose-200 text-left">
              {error}
            </div>
          )}

          <GoogleSignInButton
            mode="signin"
            onSuccess={() => navigate('/dashboard')}
            onError={(msg) => setError(msg)}
          />

          <div className="rounded-2xl bg-cream/95 dark:bg-slate-800/80 border border-white/85 dark:border-white/15 shadow-glass-sm p-4 text-left space-y-2 text-xs text-ink-secondary">
            <div className="flex items-center gap-2 font-medium text-ink">
              <ShieldCheck className="w-4 h-4 text-accent-600 dark:text-accent-400 shrink-0" />
              <span>Why Google Sign-In only?</span>
            </div>
            <p className="leading-relaxed">
              Using verified Google accounts eliminates weak passwords, reduces automated spam bots, and keeps your profile secure under HTTPS/WSS.
            </p>
          </div>

          <div className="pt-2 border-t border-border text-xs text-ink-secondary flex flex-col gap-2">
            <p>
              New to RandomVibz?{' '}
              <Link to="/signup" className="font-semibold text-accent-700 dark:text-accent-300 hover:underline">
                Create account with Google
              </Link>
            </p>
            <p className="inline-flex items-center justify-center gap-1.5 text-[11px]">
              <Lock className="w-3.5 h-3.5" />
              By continuing you confirm 18+ eligibility & agree to our{' '}
              <Link to="/terms" className="underline">Terms</Link>.
            </p>
          </div>
        </GlassCard>
      </div>
    </PageTransition>
  );
}
