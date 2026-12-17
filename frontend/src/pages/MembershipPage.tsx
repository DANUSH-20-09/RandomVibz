import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Crown, Check, CreditCard, ShieldCheck, ArrowRight, Sparkles } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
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
  const navigate = useNavigate();
  const [checkoutLoading, setCheckoutLoading] = useState<'STRIPE' | 'RAZORPAY' | null>(null);
  const [error, setError] = useState('');

  const { data: planData, isLoading } = useQuery<{
    plan: PlanConfig;
    gateways: { stripe: boolean; razorpay: boolean };
  }>({
    queryKey: ['membership', 'plans'],
    queryFn: async () => {
      const res = await fetch('/api/membership/plans');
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

  const startCheckout = async (provider: 'STRIPE' | 'RAZORPAY') => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    setError('');
    setCheckoutLoading(provider);

    try {
      const res = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
  const priceUsd = (plan.priceCentsUsd / 100).toFixed(2);
  const priceInr = Math.round(plan.pricePaiseInr / 100);
  const isActiveMember = Boolean(statusData?.isActive);

  return (
    <PageTransition className="max-w-4xl mx-auto space-y-8">
      <div className="text-center space-y-3">
        <GlassBadge tone="accent" className="mx-auto">
          <Sparkles className="w-3.5 h-3.5" />
          One Simple Plan · Zero Hidden Tiers
        </GlassBadge>
        <h1 className="font-display text-4xl font-bold text-ink">{plan.name}</h1>
        <p className="text-ink-secondary max-w-2xl mx-auto leading-relaxed">
          {plan.description}
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-rose-950/75 border border-red-200 dark:border-rose-500/35 text-xs sm:text-sm text-red-700 dark:text-rose-200 text-center">
          {error}
        </div>
      )}

      <GlassCard variant="elevated" padding="lg" className="frosted-pricing-portal grid md:grid-cols-12 gap-8 items-center">
        <div className="md:col-span-7 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-accent-50 dark:bg-accent-500/20 border border-accent-200 dark:border-accent-400/30 flex items-center justify-center">
              <Crown className="w-5 h-5 text-accent-600 dark:text-accent-400" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-ink">{plan.name}</h2>
              <p className="text-xs text-ink-secondary">
                {plan.billingIntervalDays}-day cycle · Cancel anytime
              </p>
            </div>
          </div>

          <ul className="space-y-3 text-sm text-ink">
            {plan.premiumBadgeEnabled && (
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-accent-100 dark:bg-accent-500/25 text-accent-700 dark:text-accent-200 flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3" />
                </span>
                <span>Verified Plus profile badge during video & text sessions</span>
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
                <span>Enhanced video quality constraints where hardware & network support it</span>
              </li>
            )}
            {plan.girlsOnlyEnabled && (
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-accent-100 dark:bg-accent-500/25 text-accent-700 dark:text-accent-200 flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3" />
                </span>
                <span>Girls-Only matching preference (requires verified eligibility & consent)</span>
              </li>
            )}
          </ul>

          <div className="p-3.5 rounded-2xl bg-white/65 dark:bg-slate-800/75 backdrop-blur-md border border-white/80 dark:border-white/15 shadow-glass-sm text-xs text-ink-secondary flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-accent-500 dark:text-accent-400 shrink-0 mt-0.5" />
            <span>
              Payments are verified server-side before entitlements activate. Core random video and text chat stays available to all verified members.
            </span>
          </div>
        </div>

        <div className="md:col-span-5 rounded-[20px] bg-white/70 dark:bg-slate-800/80 backdrop-blur-md border border-white/85 dark:border-white/15 shadow-glass p-6 space-y-5 text-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              Global Pricing
            </p>
            <div className="mt-2 flex items-baseline justify-center gap-1">
              <span className="font-display text-4xl font-extrabold text-ink">${priceUsd}</span>
              <span className="text-xs text-ink-secondary">USD / {plan.billingIntervalDays}d</span>
            </div>
            <p className="text-xs text-ink-secondary mt-1">
              Optional INR checkout: ₹{priceInr} INR
            </p>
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
          ) : (
            <div className="space-y-2.5">
              <GlassButton
                variant="primary"
                fullWidth
                isLoading={checkoutLoading === 'STRIPE'}
                onClick={() => startCheckout('STRIPE')}
                leftIcon={<CreditCard className="w-4 h-4" />}
              >
                {gateways.stripe ? `Subscribe $${priceUsd} (Stripe)` : 'Stripe Checkout (Configure Keys)'}
              </GlassButton>

              <GlassButton
                variant="secondary"
                fullWidth
                isLoading={checkoutLoading === 'RAZORPAY'}
                onClick={() => startCheckout('RAZORPAY')}
              >
                {gateways.razorpay ? `Pay ₹${priceInr} INR (Razorpay)` : 'Razorpay INR (Configure Keys)'}
              </GlassButton>

              <Link to="/payment" className="block text-xs text-accent-700 dark:text-accent-300 hover:underline pt-1">
                View payment history →
              </Link>
            </div>
          )}
        </div>
      </GlassCard>
    </PageTransition>
  );
}
