import { Link } from 'react-router-dom';
import { RefreshCcw, ShieldCheck, Mail } from 'lucide-react';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

export function RefundPolicyPage() {
  const sections = [
    {
      title: '1. Digital Duration Passes (1 Hour, 24 Hours, 1 Week, 1 Month, 1 Year)',
      body: 'RandomVibz Plus provides time-limited digital access passes linked to your verified Mail ID (or Google account). Benefits such as the Plus profile badge, enhanced video constraints, and verified Girls-Only matching unlock immediately after payment verification.',
    },
    {
      title: '2. Cancellation & Non-Renewal',
      body: 'You can cancel recurring renewal at any time from your Subscription page before the current pass expires. Cancellation stops future billing immediately while keeping your active pass features unlocked through the expiration timestamp shown on your Dashboard.',
    },
    {
      title: '3. When Refunds Are Eligible',
      body: 'Because digital duration passes activate instantaneously upon purchase, completed passes are generally non-refundable once used. However, we provide a full refund within 7 days if you experienced a duplicate charge, an unauthorized transaction, or a verified technical outage that prevented activating your pass.',
    },
    {
      title: '4. Processing Method & Timeline',
      body: 'Approved refunds are issued back to your original payment method through Razorpay (UPI / Indian Cards / Netbanking) or Stripe (International Cards / Wallets). Banks typically settle approved refunds within 5–7 business days.',
    },
    {
      title: '5. How to Request a Refund',
      body: 'Email support@randomvibz.com from your verified Mail ID with your payment reference ID (from Payment History), purchase date, and brief description. Our support team responds within 24–48 hours.',
    },
  ];

  return (
    <PageTransition className="max-w-4xl mx-auto space-y-8">
      <div className="text-center space-y-3">
        <GlassBadge tone="cream">Effective: December 24, 2026</GlassBadge>
        <h1 className="font-display text-4xl font-bold text-ink">Refund &amp; Cancellation Policy</h1>
        <p className="text-ink-secondary max-w-2xl mx-auto">
          Clear billing, cancellation, and refund terms for RandomVibz Plus digital passes processed via Razorpay and Stripe.
        </p>
      </div>

      <div className="space-y-4">
        {sections.map((section) => (
          <GlassCard key={section.title} variant="default" padding="lg" className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-ink">{section.title}</h2>
            <p className="text-sm text-ink-secondary leading-relaxed">{section.body}</p>
          </GlassCard>
        ))}
      </div>

      <GlassCard variant="cream" padding="lg" className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
            <RefreshCcw className="w-4 h-4 text-accent-600 dark:text-accent-400" />
            <span>Need help with a charge or pass restoration?</span>
          </div>
          <p className="text-xs sm:text-sm text-ink-secondary flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-accent-500" />
            <span>
              Contact billing &amp; grievance support:{' '}
              <a href="mailto:support@randomvibz.com" className="font-semibold text-accent-700 dark:text-accent-300 underline">
                support@randomvibz.com
              </a>
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/subscription" className="btn-secondary px-4 py-2 text-sm inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            Subscription Status
          </Link>
          <Link to="/membership" className="btn-primary px-4 py-2 text-sm">
            Membership Plans
          </Link>
        </div>
      </GlassCard>
    </PageTransition>
  );
}
