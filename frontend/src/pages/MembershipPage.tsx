import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../utils/api';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Crown,
  Check,
  CreditCard,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  Smartphone,
  Wallet,
  Globe,
  Mail,
  X,
  Clock,
  CheckCircle2,
  LogOut,
} from 'lucide-react';
import type {
  GeoLocationInfo,
  GeoPricingInfo,
  MembershipDuration,
} from '@randomvibz/shared';
import { useAuth } from '../hooks/useAuth';
import { useGeoLocation } from '../hooks/useGeoLocation';
import { DURATION_ORDER, formatForeignLocalEstimate } from '../utils/geo';
import { openRazorpayModal } from '../utils/razorpayCheckout';
import { EmailAuthForm } from '../components/EmailAuthForm';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { GlassCard, GlassBadge, GlassButton, LoadingView, PageTransition } from '../components/ui';

interface PlanConfig {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceCentsUsd: number;
  pricePaiseInr: number;
  billingIntervalDays: number;
  isActive: boolean;
  premiumBadgeEnabled: boolean;
  premiumAppearanceEnabled: boolean;
  enhancedVideoEnabled: boolean;
  girlsOnlyEnabled: boolean;
}

const DURATION_SHORT_TAG: Partial<Record<MembershipDuration, string>> = {
  '1M': 'Popular',
  '1Y': 'Best Value',
};

export function MembershipPage() {
  const { user, isAuthenticated, switchToAnonymousGuest } = useAuth();
  const { geo: contextGeo, isDevMode, devCountryOverride, setDevCountryOverride } = useGeoLocation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [selectedDuration, setSelectedDuration] = useState<MembershipDuration>('1M');
  const [indiaMethod, setIndiaMethod] = useState<'UPI' | 'CARD'>('UPI');
  const [foreignMethod, setForeignMethod] = useState<'STRIPE_CARD' | 'STRIPE_WALLET' | 'RAZORPAY_USD'>('STRIPE_CARD');
  const [checkoutLoading, setCheckoutLoading] = useState<'STRIPE' | 'RAZORPAY' | null>(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [authModalRequested, setAuthModalRequested] = useState(
    () => searchParams.get('auth') === '1' || searchParams.get('restore') === '1'
  );
  const [checkoutTurnstileToken, setCheckoutTurnstileToken] = useState<string | null>(null);
  const [checkoutTurnstileResetKey, setCheckoutTurnstileResetKey] = useState(0);

  const isGuestOrUnauthenticated = !isAuthenticated || !user || user.username.startsWith('guest_');
  const showAuthModal = authModalRequested && isGuestOrUnauthenticated;
  const stripePublishableConfigured = Boolean(
    (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined)?.trim()
  );

  const openAuthModal = () => setAuthModalRequested(true);
  const closeAuthModal = () => {
    setAuthModalRequested(false);
    if (searchParams.has('auth') || searchParams.has('restore')) {
      const next = new URLSearchParams(searchParams);
      next.delete('auth');
      next.delete('restore');
      setSearchParams(next, { replace: true });
    }
  };
  const handleMembershipAuthSuccess = () => {
    closeAuthModal();
    const from = (location.state as { from?: string } | null)?.from;
    if (from && from !== '/membership') {
      navigate(from);
    }
  };

  const { data: planData, isLoading } = useQuery<{
    plan: PlanConfig;
    geo?: GeoLocationInfo;
    pricing?: GeoPricingInfo;
    plansByDuration?: Record<MembershipDuration, GeoPricingInfo>;
    gateways: {
      stripe: boolean;
      razorpay: boolean;
      stripeMode?: 'test' | 'live' | null;
      razorpayMode?: 'test' | 'live' | null;
    };
  }>({
    queryKey: ['membership', 'plans', isDevMode ? devCountryOverride || 'auto' : 'prod'],
    queryFn: async () => {
      const params = new URLSearchParams();
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz) params.set('tz', tz);
      } catch {
        // Ignore Intl timezone failure
      }
      if (isDevMode && devCountryOverride) {
        params.set('country', devCountryOverride);
      }
      const res = await apiFetch(`/api/membership/plans?${params.toString()}`);
      const json = await res.json();
      if (!json.success) throw new Error('Unable to fetch membership plan');
      return json.data;
    },
  });

  const { data: statusData } = useQuery({
    queryKey: ['membership', 'status'],
    queryFn: async () => {
      const res = await apiFetch('/api/membership/status');
      const json = await res.json();
      return json?.data ?? null;
    },
    enabled: Boolean(isAuthenticated && user),
  });

  const { data: authConfig } = useQuery<{ googleConfigured: boolean }>({
    queryKey: ['auth', 'config'],
    queryFn: async () => {
      const res = await apiFetch('/api/auth/config');
      const json = await res.json();
      return {
        googleConfigured: Boolean(json?.data?.googleConfigured && json?.data?.googleClientId),
      };
    },
    staleTime: 5 * 60 * 1000,
  });

  const effectiveGeo = planData?.geo ?? contextGeo;
  const isIndia = effectiveGeo.isIndia;
  const plansByDuration = planData?.plansByDuration ?? effectiveGeo.plansByDuration;
  const activeOption = plansByDuration[selectedDuration] ?? effectiveGeo.pricing;

  const startCheckout = async (
    provider: 'STRIPE' | 'RAZORPAY',
    paymentMethod: 'UPI' | 'CARD' | 'WALLET'
  ) => {
    setError('');
    setSuccessMsg('');

    if (isGuestOrUnauthenticated) {
      openAuthModal();
      return;
    }

    setCheckoutLoading(provider);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (isDevMode && devCountryOverride) {
        headers['x-dev-country'] = devCountryOverride;
      }

      const res = await apiFetch('/api/payments/checkout', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          provider,
          durationTier: selectedDuration,
          paymentMethod,
          turnstileToken: checkoutTurnstileToken || undefined,
        }),
      });
      const json = await res.json();

      if (res.status === 401 && json?.error?.code === 'EMAIL_LOGIN_REQUIRED') {
        setCheckoutLoading(null);
        openAuthModal();
        return;
      }

      if (!res.ok || !json.success) {
        if (json?.error?.code?.startsWith?.('TURNSTILE')) {
          setCheckoutTurnstileResetKey((k) => k + 1);
        }
        throw new Error(json.error?.message || 'Unable to start payment checkout.');
      }

      if (provider === 'STRIPE' && json.data?.checkoutUrl) {
        window.location.href = json.data.checkoutUrl;
        return;
      }

      if (provider === 'RAZORPAY' && json.data?.orderId && json.data?.keyId) {
        await openRazorpayModal({
          keyId: json.data.keyId,
          orderId: json.data.orderId,
          amount: json.data.amount,
          currency: json.data.currency,
          durationLabel: json.data.durationLabel || activeOption.durationLabel,
          preferredMethod: paymentMethod,
          customerEmail: user?.email,
          customerName: user?.displayName || user?.username,
          onVerified: () => {
            setCheckoutLoading(null);
            setSuccessMsg(`RandomVibz Plus (${activeOption.durationLabel}) activated!`);
            void queryClient.invalidateQueries({ queryKey: ['membership', 'status'] });
            void queryClient.invalidateQueries({ queryKey: ['payments', 'history'] });
            void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
          },
          onFailed: (msg) => {
            setCheckoutLoading(null);
            setError(msg);
          },
          onDismiss: () => {
            setCheckoutLoading(null);
          },
        });
        return;
      }

      if (provider === 'RAZORPAY' && json.data?.orderId) {
        navigate(`/payment?provider=RAZORPAY&order_id=${encodeURIComponent(json.data.orderId)}`);
        return;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout unavailable right now.');
      setCheckoutLoading(null);
    }
  };

  if (isLoading || !planData) {
    return <LoadingView label="Loading membership details…" />;
  }

  const { plan, gateways } = planData;
  const isActiveMember = Boolean(statusData?.isActive);
  const usdFormatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(activeOption.amountSmallestUnit / 100);
  const inrFormatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(activeOption.amountSmallestUnit / 100);
  const localEstimate =
    !isIndia && activeOption.localCurrencyCode !== 'USD'
      ? formatForeignLocalEstimate(activeOption.localCurrencyCode, activeOption.amountSmallestUnit / 100)
      : null;

  const handleForeignPrimaryClick = () => {
    if (foreignMethod === 'RAZORPAY_USD') {
      void startCheckout('RAZORPAY', 'CARD');
    } else if (foreignMethod === 'STRIPE_WALLET') {
      void startCheckout('STRIPE', 'WALLET');
    } else {
      void startCheckout('STRIPE', 'CARD');
    }
  };

  return (
    <PageTransition className="max-w-5xl mx-auto space-y-8">
      <div className="text-center space-y-3">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <GlassBadge tone="accent">
            <Sparkles className="w-3.5 h-3.5" />
            Flexible Passes &middot; Instant Activation
          </GlassBadge>
          <GlassBadge tone="cream" data-testid="membership-country-badge">
            <span>{effectiveGeo.flag}</span>
            <span>
              {effectiveGeo.countryName} &bull; {effectiveGeo.currency}
            </span>
          </GlassBadge>
        </div>
        <h1 className="font-display text-4xl font-bold text-ink">{plan.name}</h1>
        <p className="text-ink-secondary max-w-2xl mx-auto leading-relaxed">
          {plan.description} Pick a pass duration from 1 Hour to 1 Year tailored to your region.
        </p>

        {/* Mail ID Account Status Bar (Membership Only) */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {!isGuestOrUnauthenticated && user ? (
            <>
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/35 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <Mail className="w-3.5 h-3.5" />
                <span>Linked Account: {user.email || `@${user.username}`}</span>
              </span>
              <button
                type="button"
                onClick={() => void switchToAnonymousGuest()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log out / Switch to Anonymous Guest</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={openAuthModal}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-cream/95 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-white/90 dark:border-white/15 shadow-glass-sm text-xs font-semibold text-ink transition-all"
            >
              <Mail className="w-3.5 h-3.5 text-accent-600 dark:text-indigo-300" />
              <span>Sign in with Mail ID / Restore Plus Pass</span>
            </button>
          )}
        </div>

        {isDevMode && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 text-[11px] text-ink-secondary">
            <span className="px-2 py-0.5 rounded bg-accent-500/15 text-accent-700 dark:text-indigo-300 font-semibold">
              DEV GEO
            </span>
            {[
              { code: null, label: 'Auto' },
              { code: 'IN', label: '🇮🇳 IN (₹200/mo)' },
              { code: 'US', label: '🇺🇸 US ($9.99/mo)' },
              { code: 'GB', label: '🇬🇧 GB ($9.99/mo)' },
              { code: 'DE', label: '🇩🇪 DE ($9.99/mo)' },
            ].map((opt) => {
              const active =
                (opt.code === null && !devCountryOverride) || devCountryOverride === opt.code;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setDevCountryOverride(opt.code)}
                  className={`px-2.5 py-0.5 rounded-lg border transition-colors ${
                    active
                      ? 'bg-accent-500 text-white border-accent-500'
                      : 'bg-cream/85 dark:bg-slate-800/80 border-white/80 dark:border-white/15 hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/75 border border-emerald-200 dark:border-emerald-500/35 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200 flex items-center justify-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-rose-950/75 border border-red-200 dark:border-rose-500/35 text-xs sm:text-sm text-red-700 dark:text-rose-200 text-center">
          {error}
        </div>
      )}

      {/* Duration Selector Bar (1 Hour, 24 Hours, 1 Week, 1 Month, 1 Year) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
          <Clock className="w-3.5 h-3.5 text-accent-500 dark:text-indigo-300" />
          <span>Choose Pass Duration</span>
        </div>
        <div
          role="radiogroup"
          aria-label="Pass duration options"
          className="grid grid-cols-2 sm:grid-cols-5 gap-2.5"
        >
          {DURATION_ORDER.map((tier) => {
            const opt = plansByDuration[tier];
            const selected = selectedDuration === tier;
            const tag = DURATION_SHORT_TAG[tier];
            return (
              <button
                key={tier}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setSelectedDuration(tier)}
                className={`relative rounded-2xl p-3.5 text-center border backdrop-blur-xl transition-all ${
                  selected
                    ? 'bg-accent-500/15 dark:bg-accent-500/25 border-accent-500 shadow-accent-soft ring-2 ring-accent-500/25'
                    : 'bg-white/75 dark:bg-slate-900/75 border-white/85 dark:border-white/15 hover:border-accent-300 shadow-glass-sm'
                }`}
              >
                {tag && (
                  <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-accent-500 text-white text-[10px] font-bold whitespace-nowrap shadow-xs">
                    {tag}
                  </span>
                )}
                <p className="font-display text-sm font-bold text-ink">{opt.durationLabel}</p>
                <p className="font-display text-xl font-extrabold text-accent-700 dark:text-indigo-300 mt-0.5">
                  {opt.displayPrice}
                </p>
                <p className="text-[11px] text-ink-secondary">{opt.currency}</p>
              </button>
            );
          })}
        </div>
      </div>

      <GlassCard variant="elevated" padding="lg" className="frosted-pricing-portal grid md:grid-cols-12 gap-8 items-start">
        <div className="md:col-span-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-accent-50 dark:bg-white/10 border border-accent-200 dark:border-white/15 flex items-center justify-center">
              <Crown className="w-5 h-5 text-accent-600 dark:text-indigo-300" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-ink">
                {plan.name} &middot; {activeOption.durationLabel}
              </h2>
              <p className="text-xs text-ink-secondary">
                Instant activation after verified payment
              </p>
            </div>
          </div>

          <ul className="space-y-3 text-sm text-ink">
            {plan.premiumBadgeEnabled && (
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-accent-100 dark:bg-accent-500/25 text-accent-700 dark:text-accent-200 flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3" />
                </span>
                <span>Verified Plus profile badge during video &amp; text sessions</span>
              </li>
            )}
            {plan.premiumAppearanceEnabled && (
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-accent-100 dark:bg-accent-500/25 text-accent-700 dark:text-accent-200 flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3" />
                </span>
                <span>Elevated premium profile appearance card</span>
              </li>
            )}
            {plan.enhancedVideoEnabled && (
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-accent-100 dark:bg-accent-500/25 text-accent-700 dark:text-accent-200 flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3" />
                </span>
                <span>Enhanced video quality constraints where hardware &amp; network support it</span>
              </li>
            )}
            {plan.girlsOnlyEnabled && (
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-accent-100 dark:bg-accent-500/25 text-accent-700 dark:text-accent-200 flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3" />
                </span>
                <span>Girls-Only matching preference (requires verified eligibility &amp; consent)</span>
              </li>
            )}
          </ul>

          <div className="p-3.5 rounded-2xl bg-white/65 dark:bg-slate-800/75 backdrop-blur-md border border-white/80 dark:border-white/15 shadow-glass-sm text-xs text-ink-secondary flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-accent-500 dark:text-indigo-300 shrink-0 mt-0.5" />
            <span>
              Prices and pass expiries are locked on our server by IP country and verified directly with Razorpay or Stripe webhooks before Plus activates.
            </span>
          </div>
        </div>

        <div className="md:col-span-6 rounded-[20px] bg-white/75 dark:bg-slate-800/80 backdrop-blur-md border border-white/85 dark:border-white/15 shadow-glass p-6 space-y-5 text-center">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              <span aria-hidden="true">{effectiveGeo.flag}</span>
              <span>
                {isIndia
                  ? 'INDIA PRICING'
                  : `GLOBAL PRICING • ${effectiveGeo.countryName.toUpperCase()}`}
              </span>
            </div>

            {isIndia ? (
              <>
                <div className="mt-1 flex items-baseline justify-center gap-1.5">
                  <span data-testid="membership-price" className="font-display text-4xl font-extrabold text-ink">
                    {inrFormatted}
                  </span>
                  <span className="text-xs text-ink-secondary">
                    INR / {activeOption.durationLabel}
                  </span>
                </div>
                <p className="text-xs text-ink-secondary">
                  🇮🇳 India local rate &bull; Billed in INR via Razorpay
                </p>
              </>
            ) : (
              <>
                <div className="mt-1 flex items-baseline justify-center gap-1.5">
                  <span data-testid="membership-price" className="font-display text-4xl font-extrabold text-ink">
                    {usdFormatted}
                  </span>
                  <span className="text-xs text-ink-secondary">
                    USD / {activeOption.durationLabel}
                  </span>
                </div>
                <p className="text-xs text-ink-secondary">
                  {localEstimate
                    ? `${localEstimate} approx. (${activeOption.localCurrencyCode}) • Billed in USD`
                    : `${effectiveGeo.countryName} • USD ($)`}
                </p>
              </>
            )}
          </div>

          {isActiveMember ? (
            <div className="space-y-3">
              <GlassBadge tone="success" dot className="mx-auto">
                Active Membership
              </GlassBadge>
              <Link to="/subscription" className="btn-primary w-full py-3 text-sm">
                <span>Manage Subscription</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : isIndia ? (
            <div className="space-y-3 text-left">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary text-center">
                Select Payment Option (Razorpay)
              </p>

              <div className="grid gap-2">
                <button
                  type="button"
                  onClick={() => setIndiaMethod('UPI')}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-all ${
                    indiaMethod === 'UPI'
                      ? 'bg-accent-500/15 dark:bg-accent-500/25 border-accent-500 text-ink'
                      : 'bg-cream/85 dark:bg-slate-900/70 border-white/80 dark:border-white/15 text-ink-secondary hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Smartphone className="w-4 h-4 text-accent-600 dark:text-indigo-300 shrink-0" />
                    <span>
                      <span className="block text-xs font-bold text-ink">
                        UPI Apps (PhonePe, Google Pay / GPay, Paytm)
                      </span>
                      <span className="block text-[11px] text-ink-secondary">
                        Instant UPI QR &amp; app intent via Razorpay
                      </span>
                    </span>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    UPI
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIndiaMethod('CARD')}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-all ${
                    indiaMethod === 'CARD'
                      ? 'bg-accent-500/15 dark:bg-accent-500/25 border-accent-500 text-ink'
                      : 'bg-cream/85 dark:bg-slate-900/70 border-white/80 dark:border-white/15 text-ink-secondary hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <CreditCard className="w-4 h-4 text-accent-600 dark:text-indigo-300 shrink-0" />
                    <span>
                      <span className="block text-xs font-bold text-ink">
                        Cards &amp; Netbanking (Visa, Mastercard, RuPay)
                      </span>
                      <span className="block text-[11px] text-ink-secondary">
                        Credit/debit cards, wallets &amp; major Indian banks
                      </span>
                    </span>
                  </span>
                </button>
              </div>

              <div className="space-y-2 pt-1 text-center">
                {!isGuestOrUnauthenticated && (
                  <TurnstileWidget
                    appearance="interaction-only"
                    size="compact"
                    resetKey={checkoutTurnstileResetKey}
                    onToken={setCheckoutTurnstileToken}
                  />
                )}
                <GlassButton
                  variant="primary"
                  fullWidth
                  isLoading={checkoutLoading === 'RAZORPAY'}
                  onClick={() => void startCheckout('RAZORPAY', indiaMethod)}
                  leftIcon={
                    indiaMethod === 'UPI' ? (
                      <Smartphone className="w-4 h-4" />
                    ) : (
                      <CreditCard className="w-4 h-4" />
                    )
                  }
                >
                  {isGuestOrUnauthenticated
                    ? `Sign in with Mail ID & Pay ${inrFormatted}`
                    : gateways.razorpay
                    ? indiaMethod === 'UPI'
                      ? `Pay ${inrFormatted} INR · PhonePe / GPay / UPI`
                      : `Pay ${inrFormatted} INR · Cards / Netbanking`
                    : `Razorpay (Pay ${inrFormatted} INR · Configure Keys)`}
                </GlassButton>

                <GlassButton
                  variant="secondary"
                  fullWidth
                  isLoading={checkoutLoading === 'STRIPE'}
                  onClick={() => void startCheckout('STRIPE', 'CARD')}
                >
                  {gateways.stripe
                    ? `Card Checkout (Stripe${gateways.stripeMode === 'test' ? ' Test' : ''} · ${inrFormatted} INR)`
                    : 'Stripe Card Checkout (Configure Keys)'}
                </GlassButton>
                {gateways.stripe && !stripePublishableConfigured && (
                  <p className="text-[11px] text-ink-muted">
                    Server Stripe Checkout active (add <code>VITE_STRIPE_PUBLISHABLE_KEY</code> on Vercel for publishable metadata)
                  </p>
                )}

                <Link to="/payment" className="block text-xs text-accent-700 dark:text-accent-300 hover:underline pt-1">
                  View payment history &rarr;
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-left">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary text-center">
                International Payment Methods ({effectiveGeo.currency})
              </p>

              <div className="grid gap-2">
                <button
                  type="button"
                  onClick={() => setForeignMethod('STRIPE_CARD')}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-all ${
                    foreignMethod === 'STRIPE_CARD'
                      ? 'bg-accent-500/15 dark:bg-accent-500/25 border-accent-500 text-ink'
                      : 'bg-cream/85 dark:bg-slate-900/70 border-white/80 dark:border-white/15 text-ink-secondary hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <CreditCard className="w-4 h-4 text-accent-600 dark:text-indigo-300 shrink-0" />
                    <span>
                      <span className="block text-xs font-bold text-ink">
                        Global Credit &amp; Debit Cards
                      </span>
                      <span className="block text-[11px] text-ink-secondary">
                        Visa, Mastercard, Amex &amp; Discover via Stripe
                      </span>
                    </span>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                    Cards
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setForeignMethod('STRIPE_WALLET')}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-all ${
                    foreignMethod === 'STRIPE_WALLET'
                      ? 'bg-accent-500/15 dark:bg-accent-500/25 border-accent-500 text-ink'
                      : 'bg-cream/85 dark:bg-slate-900/70 border-white/80 dark:border-white/15 text-ink-secondary hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Wallet className="w-4 h-4 text-accent-600 dark:text-indigo-300 shrink-0" />
                    <span>
                      <span className="block text-xs font-bold text-ink">
                        Google Pay &amp; Apple Pay Wallet
                      </span>
                      <span className="block text-[11px] text-ink-secondary">
                        One-tap express mobile &amp; browser wallet via Stripe
                      </span>
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setForeignMethod('RAZORPAY_USD')}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-all ${
                    foreignMethod === 'RAZORPAY_USD'
                      ? 'bg-accent-500/15 dark:bg-accent-500/25 border-accent-500 text-ink'
                      : 'bg-cream/85 dark:bg-slate-900/70 border-white/80 dark:border-white/15 text-ink-secondary hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Globe className="w-4 h-4 text-accent-600 dark:text-indigo-300 shrink-0" />
                    <span>
                      <span className="block text-xs font-bold text-ink">
                        Razorpay International Cards (USD)
                      </span>
                      <span className="block text-[11px] text-ink-secondary">
                        International Visa, Mastercard &amp; Amex in USD
                      </span>
                    </span>
                  </span>
                </button>
              </div>

              <div className="space-y-2 pt-1 text-center">
                {!isGuestOrUnauthenticated && (
                  <TurnstileWidget
                    appearance="interaction-only"
                    size="compact"
                    resetKey={checkoutTurnstileResetKey}
                    onToken={setCheckoutTurnstileToken}
                  />
                )}
                <GlassButton
                  variant="primary"
                  fullWidth
                  isLoading={checkoutLoading !== null}
                  onClick={handleForeignPrimaryClick}
                  leftIcon={<CreditCard className="w-4 h-4" />}
                >
                  {isGuestOrUnauthenticated
                    ? `Sign in with Mail ID & Pay ${usdFormatted} USD`
                    : foreignMethod === 'RAZORPAY_USD'
                    ? gateways.razorpay
                      ? `Pay ${usdFormatted} USD · Razorpay Intl`
                      : `Razorpay Intl (${usdFormatted} USD · Configure Keys)`
                    : gateways.stripe
                    ? `Pay ${usdFormatted} USD · ${foreignMethod === 'STRIPE_WALLET' ? 'GPay / Apple Pay' : 'Stripe Cards'}`
                    : `Stripe Checkout (${usdFormatted} USD · Configure Keys)`}
                </GlassButton>

                <Link to="/payment" className="block text-xs text-accent-700 dark:text-accent-300 hover:underline pt-1">
                  View payment history &rarr;
                </Link>
              </div>
            </div>
          )}
        </div>
      </GlassCard>

      {/* Mail ID Authentication Modal before Plus Purchase */}
      {showAuthModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="plus-email-auth-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
        >
          <GlassCard variant="elevated" padding="lg" className="relative w-full max-w-md space-y-4">
            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Close sign in dialog"
              className="absolute right-4 top-4 p-1.5 rounded-xl bg-cream/90 dark:bg-white/10 text-ink-secondary hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>

            <EmailAuthForm
              initialMode="register"
              title="Sign in with Mail ID for Plus"
              subtitle={`Link your ${activeOption.durationLabel} (${activeOption.displayPrice}) RandomVibz Plus pass to your Email ID or restore an existing pass.`}
              onSuccess={handleMembershipAuthSuccess}
            />

            {authConfig?.googleConfigured && (
              <>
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
                  mode="signin"
                  hideWhenUnconfigured
                  onSuccess={handleMembershipAuthSuccess}
                  onError={(msg) => setError(msg)}
                />
              </>
            )}
          </GlassCard>
        </div>
      )}
    </PageTransition>
  );
}
