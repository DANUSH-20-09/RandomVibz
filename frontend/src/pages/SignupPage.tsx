import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ShieldCheck } from 'lucide-react';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { BrandLogo } from '../components/BrandLogo';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

export function SignupPage() {
  const navigate = useNavigate();
  const [error, setError] = useState('');

  return (
    <PageTransition className="py-10 sm:py-16">
      <div className="max-w-lg mx-auto">
        <GlassCard variant="elevated" padding="lg" className="space-y-6">
          <div className="text-center space-y-3">
            <div className="flex justify-center">
              <BrandLogo />
            </div>
            <GlassBadge tone="accent" className="mx-auto">
              18+ Adults Only · Instant Onboarding
            </GlassBadge>
            <h1 className="font-display text-3xl font-bold text-ink">Join RandomVibz</h1>
            <p className="text-sm text-ink-secondary">
              Create your account cleanly using Google. Next, you’ll confirm your 18+ date of birth and select your chat preferences.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <GoogleSignInButton
            mode="signup"
            onSuccess={() => navigate('/onboarding')}
            onError={(msg) => setError(msg)}
          />

          <div className="rounded-2xl bg-cream dark:bg-slate-800/80 border border-border p-5 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              What happens after Google Sign-In
            </p>
            {[
              'Verify your age (18+ mandatory enforcement)',
              'Choose your default language & privacy preferences',
              'Enter real one-to-one Video or Text matching immediately',
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5 text-sm text-ink">
                <span className="w-5 h-5 rounded-full bg-white dark:bg-slate-700 border border-border flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3 text-accent-600 dark:text-accent-400" />
                </span>
                <span>{item}</span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-accent-600 dark:text-accent-400" />
              No duplicate accounts allowed
            </span>
            <Link to="/login" className="font-semibold text-accent-700 dark:text-accent-300 hover:underline">
              Already signed up? Sign in →
            </Link>
          </div>
        </GlassCard>
      </div>
    </PageTransition>
  );
}
