import { Link } from 'react-router-dom';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

export function TermsPage() {
  const sections = [
    {
      title: '1. Eligibility (18+ Only)',
      body: 'RandomVibz is strictly intended for adults aged 18 years or older. All users sign in via Google Authentication and must verify their date of birth during onboarding before accessing video calling, text chat, or membership upgrades.',
    },
    {
      title: '2. Communication Rules',
      body: 'You agree not to engage in harassment, hate speech, nudity, sexual misconduct, violence, threats, spamming, automated bots, or impersonation. RandomVibz excludes screen sharing, file sharing, and conversation recording tools across the platform.',
    },
    {
      title: '3. Memberships & Payments',
      body: 'RandomVibz offers one optional membership plan processed via secure payment gateways (Stripe for global cards/wallets in USD and optional Razorpay for INR). Membership unlocks server-verified upon gateway webhook/payment confirmation and may be cancelled anytime prior to renewal.',
    },
    {
      title: '4. Moderation & Account Suspension',
      body: 'We reserve the right to restrict, suspend, or permanently terminate accounts that violate these Terms or Community Guidelines. Users can block or report abusive partners immediately during any session.',
    },
    {
      title: '5. Limitation of Liability',
      body: 'RandomVibz is provided on an "as is" and "as available" basis. While we invest in TURN relays, encryption, and active moderation, we are not responsible for the conduct of third-party users or operating-system captures outside browser control.',
    },
  ];

  return (
    <PageTransition className="max-w-4xl mx-auto space-y-8">
      <div className="text-center space-y-3">
        <GlassBadge tone="neutral">Effective: December 17, 2026</GlassBadge>
        <h1 className="font-display text-4xl font-bold text-ink">Terms and Conditions</h1>
        <p className="text-ink-secondary max-w-2xl mx-auto">
          Please read these Terms carefully before using randomvibz.com.
        </p>
      </div>

      <GlassCard variant="cream" padding="lg">
        <p className="text-sm text-ink leading-relaxed">
          By signing into RandomVibz with Google and continuing past onboarding, you confirm that you are at least 18 years old and agree to abide by these Terms of Service, our{' '}
          <Link to="/privacy" className="text-accent-700 font-medium underline">Privacy Policy</Link>, and our{' '}
          <Link to="/guidelines" className="text-accent-700 font-medium underline">Community Guidelines</Link>.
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
