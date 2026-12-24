import { type ReactNode, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ShieldCheck, Loader2, ArrowRight, RefreshCw } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { apiFetch } from '../utils/api';
import { BrandLogo } from './BrandLogo';
import { TurnstileWidget } from './TurnstileWidget';
import { GlassCard, GlassBadge } from './ui';

const TURNSTILE_VERIFIED_SESSION_KEY = 'rv_turnstile_verified';
let memoryTurnstileVerified = false;

const PUBLIC_INFO_PREFIXES = [
  '/privacy',
  '/terms',
  '/refund-policy',
  '/safety',
  '/guidelines',
  '/about',
  '/help',
];

function readSessionHumanVerified(): boolean {
  if (memoryTurnstileVerified) return true;
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(TURNSTILE_VERIFIED_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markSessionHumanVerified(): void {
  memoryTurnstileVerified = true;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(TURNSTILE_VERIFIED_SESSION_KEY, '1');
  } catch {
    // Ignore storage restrictions; in-memory flag covers active tab
  }
}

/**
 * Displays a visible Cloudflare Turnstile + 18+ security gate whenever a visitor opens
 * RandomVibz from a new browser/mobile session before entering interactive pages.
 */
export function TurnstileEntryGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { user, isMembershipSession, isPlusActive, startGuestSession } = useAuth();

  const [verified, setVerified] = useState<boolean>(() => readSessionHumanVerified());
  const [adultChecked, setAdultChecked] = useState<boolean>(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');

  const isAdultEffective = adultChecked || Boolean(user?.isAdult);
  const isPublicPolicyRoute = PUBLIC_INFO_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const bypassForTestOrDevWithoutSiteKey =
    import.meta.env.MODE === 'test' ||
    (import.meta.env.DEV &&
      !(import.meta.env.VITE_CLOUDFLARE_TURNSTILE_SITE_KEY as string | undefined)?.trim());

  const handleCompleteCheck = async () => {
    setError('');
    if (!isAdultEffective) {
      setError('Please confirm you are 18+ and accept the Terms & Guidelines to continue.');
      return;
    }
    if (!turnstileToken) {
      setError('Please complete the Cloudflare verification check above.');
      return;
    }

    setVerifying(true);
    try {
      if (isMembershipSession || isPlusActive) {
        const res = await apiFetch('/api/auth/verify-human', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ turnstileToken }),
        });
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.error?.message || 'Human verification failed. Please retry.');
        }
      } else {
        await startGuestSession({
          confirmAdult: true,
          acceptTerms: true,
          language: user?.language || 'en',
          turnstileToken,
        });
      }

      markSessionHumanVerified();
      setVerified(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed. Please try again.');
      setTurnstileToken(null);
      setResetKey((k) => k + 1);
    } finally {
      setVerifying(false);
    }
  };

  if (bypassForTestOrDevWithoutSiteKey || isPublicPolicyRoute || verified) {
    return <>{children}</>;
  }

  return (
    <div className="relative z-20 flex-1 flex items-center justify-center px-4 py-10">
      <GlassCard variant="elevated" padding="lg" className="w-full max-w-md space-y-5 text-center">
        <div className="flex justify-center">
          <BrandLogo />
        </div>

        <div className="space-y-2">
          <GlassBadge tone="accent" className="mx-auto">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            Cloudflare Security Check
          </GlassBadge>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink">
            Verify you are human
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
            Every browser and mobile visitor completes this quick human check before entering RandomVibz live video and text chat.
          </p>
        </div>

        <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-cream/90 dark:bg-slate-800/80 border border-white/85 dark:border-white/15 shadow-glass-sm text-left cursor-pointer">
          <input
            type="checkbox"
            checked={isAdultEffective}
            onChange={(e) => {
              setAdultChecked(e.target.checked);
              if (error) setError('');
            }}
            className="mt-0.5 rounded border-border-subtle text-accent-500 focus:ring-accent-500 shrink-0"
          />
          <span className="text-xs text-ink leading-snug">
            I confirm I am <strong>18 or older</strong> and accept the{' '}
            <Link to="/terms" className="text-accent-700 dark:text-accent-300 font-semibold underline">
              Terms of Service
            </Link>{' '}
            &amp;{' '}
            <Link to="/privacy" className="text-accent-700 dark:text-accent-300 font-semibold underline">
              Privacy Policy
            </Link>
            .
          </span>
        </label>

        <div className="py-1 flex flex-col items-center gap-2">
          <TurnstileWidget
            appearance="always"
            size="normal"
            resetKey={resetKey}
            onToken={(tok) => {
              setTurnstileToken(tok);
              if (tok && error) setError('');
            }}
          />
          {!turnstileToken && (
            <button
              type="button"
              onClick={() => setResetKey((k) => k + 1)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-secondary hover:text-ink underline"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Reload Cloudflare check</span>
            </button>
          )}
        </div>

        {error && (
          <p role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-rose-950/75 border border-red-200 dark:border-rose-500/35 text-xs font-medium text-red-700 dark:text-rose-200">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={verifying || !turnstileToken || !isAdultEffective}
          onClick={() => void handleCompleteCheck()}
          className="btn-primary w-full py-3 text-sm font-bold gap-2 disabled:opacity-60"
        >
          {verifying ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Verifying with Cloudflare…</span>
            </>
          ) : (
            <>
              <span>Verify &amp; Enter RandomVibz</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </GlassCard>
    </div>
  );
}
