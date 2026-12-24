import { Link } from 'react-router-dom';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

export function TermsPage() {
  const sections = [
    {
      title: '1. Eligibility (18+ Adults Only)',
      body: 'RandomVibz is strictly limited to adults aged 18 years or older. Entering anonymous Video or Text chat requires explicit 18+ confirmation, acceptance of these Terms, and Cloudflare Turnstile human verification. Purchasing or restoring RandomVibz Plus requires Mail ID OTP or Google verification.',
    },
    {
      title: '2. Acceptable Use & Prohibited Conduct',
      body: 'You agree not to engage in harassment, hate speech, non-consensual content, nudity, sexual misconduct, underage activity, threats, spamming, automated bots, or impersonation. Screen sharing, file sharing, and platform recording are excluded across RandomVibz.',
    },
    {
      title: '3. RandomVibz Plus Passes & Billing',
      body: 'RandomVibz Plus offers time-based digital passes (1 Hour, 24 Hours, 1 Week, 1 Month, 1 Year) priced regionally via Razorpay (INR/UPI/Cards) and Stripe (USD/International Cards & Wallets). Plus benefits activate strictly after server-side signature/webhook verification. See our Refund Policy for refund terms.',
    },
    {
      title: '4. Moderation, Blocks & Bans',
      body: 'We reserve the right to temporarily restrict or permanently suspend accounts and sessions that violate these Terms or accumulate multiple safety reports. Blocking a partner immediately disconnects the call and prevents future matching.',
    },
    {
      title: '5. Contact & Limitation of Liability',
      body: 'RandomVibz is provided "as is" and "as available." While we apply TURN/STUN transport security, rate limits, and automated safety moderation, we are not responsible for external third-party conduct. Questions or grievances: support@randomvibz.com.',
    },
  ];

  return (
    <PageTransition className="max-w-4xl mx-auto space-y-8">
      <div className="text-center space-y-3">
        <GlassBadge tone="neutral">Effective: December 24, 2026</GlassBadge>
        <h1 className="font-display text-4xl font-bold text-ink">Terms of Service</h1>
        <p className="text-ink-secondary max-w-2xl mx-auto">
          User Agreement and rules governing access to randomvibz.com.
        </p>
      </div>

      <GlassCard variant="cream" padding="lg">
        <p className="text-sm text-ink leading-relaxed">
          By using RandomVibz, entering any matching queue, or purchasing RandomVibz Plus, you confirm that you are at least 18 years old and agree to these Terms of Service, our{' '}
          <Link to="/privacy" className="text-accent-700 dark:text-accent-300 font-medium underline">Privacy Policy</Link>,{' '}
          <Link to="/refund-policy" className="text-accent-700 dark:text-accent-300 font-medium underline">Refund Policy</Link>, and{' '}
          <Link to="/safety" className="text-accent-700 dark:text-accent-300 font-medium underline">Safety Guidelines</Link>.
        </p>
      </GlassCard>

      <div className="space-y-4">
        {sections.map((section) => (
          <GlassCard key={section.title} variant="default" padding="lg" className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-ink">{section.title}</h2>
            <p className="text-sm text-ink-secondary leading-relaxed">{section.body}</p>
          </GlassCard>
        ))}
      </div>
    </PageTransition>
  );
}
