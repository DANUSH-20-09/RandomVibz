import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Crown, Check, CreditCard, ShieldCheck, ArrowRight, Sparkles } from 'lucide-react';
import type { GeoLocationInfo, GeoPricingInfo } from '@randomvibz/shared';
import { useAuth } from '../hooks/useAuth';
import { useGeoLocation } from '../hooks/useGeoLocation';
import { formatForeignLocalEstimate } from '../utils/geo';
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

export function MembershipPage() {
  const { isAuthenticated } = useAuth();
  const { geo: contextGeo, isDevMode, devCountryOverride, setDevCountryOverride } = useGeoLocation();
  const navigate = useNavigate();
  const [checkoutLoading, setCheckoutLoading] = useState<'STRIPE' | 'RAZORPAY' | null>(null);
  const [error, setError] = useState('');

  const { data: planData, isLoading } = useQuery<{
    plan: PlanConfig;
    geo?: GeoLocationInfo;
    pricing?: GeoPricingInfo;
    gateways: { stripe: boolean; razorpay: boolean };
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
      const res = await fetch(`/api/membership/plans?${params.toString()}`);
      const json = await res.json();
      if (!json.success) throw new Error('Unable to fetch membership plan');
      return json.data;
    },
  });

  const { data: statusData } = useQuery({
    queryKey: ['membership', 'status'],
    queryFn: async () => {
      const res = await fetch('/api/membership/status', { credentials: 'include' });
      const json = await res.json();
      return json?.data ?? null;
    },
    enabled: isAuthenticated,
  });

  const effectiveGeo = planData?.geo ?? contextGeo;
  const effectivePricing = planData?.pricing ?? effectiveGeo.pricing;
  const isIndia = effectiveGeo.isIndia;

  const startCheckout = async (provider: 'STRIPE' | 'RAZORPAY') => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    setError('');
    setCheckoutLoading(provider);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (isDevMode && devCountryOverride) {
        headers['x-dev-country'] = devCountryOverride;
      }

      const res = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ provider }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Unable to start payment checkout.');
      }

      if (provider === 'STRIPE' && json.data?.checkoutUrl) {
        window.location.href = json.data.checkoutUrl;
        return;
      }

      if (provider === 'RAZORPAY' && json.data?.orderId) {
        navigate(`/payment?provider=RAZORPAY&order_id=${encodeURIComponent(json.data.orderId)}`);
        return;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout unavailable right now.');
    } finally {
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
  }).format(9.99);
  const inrFormatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(200);
  const localEstimate =
    !isIndia && effectivePricing.localCurrencyCode !== 'USD'
      ? formatForeignLocalEstimate(effectivePricing.localCurrencyCode, 9.99)
      : null;

  return (
    <PageTransition className="max-w-4xl mx-auto space-y-8">
      <div className="text-center space-y-3">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <GlassBadge tone="accent">
            <Sparkles className="w-3.5 h-3.5" />
            One Simple Plan &middot; Zero Hidden Tiers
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
          {plan.description}
        </p>

        {isDevMode && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 text-[11px] text-ink-secondary">
            <span className="px-2 py-0.5 rounded bg-accent-500/15 text-accent-700 dark:text-indigo-300 font-semibold">
              DEV GEO
            </span>
            {[
              { code: null, label: 'Auto' },
              { code: 'IN', label: '🇮🇳 IN (₹200)' },
              { code: 'US', label: '🇺🇸 US ($9.99)' },
              { code: 'GB', label: '🇬🇧 GB ($9.99)' },
              { code: 'DE', label: '🇩🇪 DE ($9.99)' },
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

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-rose-950/75 border border-red-200 dark:border-rose-500/35 text-xs sm:text-sm text-red-700 dark:text-rose-200 text-center">
          {error}
        </div>
      )}

      <GlassCard variant="elevated" padding="lg" className="frosted-pricing-portal grid md:grid-cols-12 gap-8 items-center">
        <div className="md:col-span-7 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-accent-50 dark:bg-white/10 border border-accent-200 dark:border-white/15 flex items-center justify-center">
              <Crown className="w-5 h-5 text-accent-600 dark:text-indigo-300" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-ink">{plan.name}</h2>
              <p className="text-xs text-ink-secondary">
                {plan.billingIntervalDays}-day cycle &middot; Cancel anytime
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
                <span>Warm cream premium profile appearance card</span>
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
              Payments are calculated and verified strictly on our backend by IP region before entitlements activate. Core random video and text chat stays available to all verified members.
            </span>
          </div>
        </div>

        <div className="md:col-span-5 rounded-[20px] bg-white/70 dark:bg-slate-800/80 backdrop-blur-md border border-white/85 dark:border-white/15 shadow-glass p-6 space-y-5 text-center">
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
                <div className="mt-2 flex items-baseline justify-center gap-1.5">
                  <span data-testid="membership-price" className="font-display text-4xl font-extrabold text-ink">
                    {inrFormatted}
                  </span>
                  <span className="text-xs text-ink-secondary">
                    INR / {plan.billingIntervalDays}d
                  </span>
                </div>
                <p className="text-xs text-ink-secondary">
                  🇮🇳 India local rate &bull; Billed in INR
                </p>
              </>
            ) : (
              <>
                <div className="mt-2 flex items-baseline justify-center gap-1.5">
                  <span data-testid="membership-price" className="font-display text-4xl font-extrabold text-ink">
                    {usdFormatted}
                  </span>
                  <span className="text-xs text-ink-secondary">
                    USD / {plan.billingIntervalDays}d
                  </span>
                </div>
                <p className="text-xs text-ink-secondary">
                  {localEstimate
                    ? `${localEstimate} approx. (${effectivePricing.localCurrencyCode}) • Billed in USD`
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
            <div className="space-y-2.5">
              <GlassButton
                variant="primary"
                fullWidth
                isLoading={checkoutLoading === 'RAZORPAY'}
                onClick={() => startCheckout('RAZORPAY')}
                leftIcon={<CreditCard className="w-4 h-4" />}
              >
                {gateways.razorpay
                  ? 'Razorpay (Pay ₹200 INR)'
                  : 'Razorpay (Pay ₹200 INR) · Configure Keys'}
              </GlassButton>

              <GlassButton
                variant="secondary"
                fullWidth
                isLoading={checkoutLoading === 'STRIPE'}
                onClick={() => startCheckout('STRIPE')}
              >
                {gateways.stripe
                  ? 'Card Checkout (Stripe · ₹200 INR)'
                  : 'Stripe Card Checkout (Configure Keys)'}
              </GlassButton>

              <Link to="/payment" className="block text-xs text-accent-700 dark:text-accent-300 hover:underline pt-1">
                View payment history &rarr;
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              <GlassButton
                variant="primary"
                fullWidth
                isLoading={checkoutLoading === 'STRIPE'}
                onClick={() => startCheckout('STRIPE')}
                leftIcon={<CreditCard className="w-4 h-4" />}
              >
                {gateways.stripe
                  ? 'Stripe Checkout ($9.99 USD)'
                  : 'Stripe Checkout ($9.99 USD) · Configure Keys'}
              </GlassButton>

              <Link to="/payment" className="block text-xs text-accent-700 dark:text-accent-300 hover:underline pt-1">
                View payment history &rarr;
              </Link>
            </div>
          )}
        </div>
      </GlassCard>
    </PageTransition>
  );
}
