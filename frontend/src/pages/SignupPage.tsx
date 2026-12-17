import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { EmailAuthForm } from '../components/EmailAuthForm';
import { BrandLogo } from '../components/BrandLogo';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

export function SignupPage() {
  const navigate = useNavigate();
  const [error, setError] = useState('');

  return (
    <PageTransition className="py-8 sm:py-14">
      <div className="max-w-md mx-auto">
        <GlassCard variant="elevated" padding="lg" className="space-y-5">
          <div className="text-center space-y-2.5">
            <div className="flex justify-center">
              <BrandLogo />
            </div>
            <GlassBadge tone="accent" className="mx-auto">
              18+ Adults Only &middot; Quick Account
            </GlassBadge>
            <h1 className="font-display text-3xl font-bold text-ink">Join RandomVibz</h1>
            <p className="text-xs sm:text-sm text-ink-secondary">
              Create your account with your Email ID to unlock Dashboard sync and RandomVibz Plus passes.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-rose-950/75 border border-red-200 dark:border-rose-500/35 text-xs text-red-700 dark:text-rose-200">
              {error}
            </div>
          )}

          <EmailAuthForm
            initialMode="register"
            onSuccess={() => navigate('/dashboard')}
            onError={(msg) => setError(msg)}
          />

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
              <span className="px-3 rounded-full bg-cream dark:bg-slate-800 text-ink-muted">
                Or continue with Google
              </span>
            </div>
          </div>

          <GoogleSignInButton
            mode="signup"
            onSuccess={() => navigate('/onboarding')}
            onError={(msg) => setError(msg)}
          />

          <div className="flex items-center justify-between pt-2 border-t border-border text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-accent-600 dark:text-indigo-300" />
              Encrypted account sessions
            </span>
            <Link to="/login" className="font-semibold text-accent-700 dark:text-accent-300 hover:underline">
              Sign in →
            </Link>
          </div>
        </GlassCard>
      </div>
    </PageTransition>
  );
}
