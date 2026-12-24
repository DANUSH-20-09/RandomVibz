import { Link } from 'react-router-dom';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

export function PrivacyPage() {
  const sections = [
    {
      title: '1. Cloudflare Turnstile & Optional Mail ID',
      items: [
        'Anonymous Video and Text chat only requires 18+ confirmation and Cloudflare Turnstile human verification — no Mail ID or password is required to chat.',
        'Mail ID (verified via 6-digit one-time passcode) or optional Google Sign-In is only requested if you choose to purchase, manage, or restore RandomVibz Plus passes across devices.',
        'IP addresses are processed transiently in memory/headers to determine local regional pricing (INR vs. USD), prevent spam with Redis rate limits, and store one-way cryptographic IP hashes on abuse reports.',
      ],
    },
    {
      title: '2. Audio, Video & Text Handling (Zero Recording)',
      items: [
        'Live WebRTC audio and video streams are transmitted directly peer-to-peer (or via STUN/TURN relays) and are NEVER recorded, archived, or stored by RandomVibz.',
        'RandomVibz excludes screen sharing, file sharing, chat file uploads, and screenshot capture controls.',
        'Random chat messages are routed strictly between active paired participants and isolated per session.',
      ],
    },
    {
      title: '3. Payments, Tokens & Third-Party Processors',
      items: [
        'Authenticated sessions use signed Bearer JWT tokens and/or secure HTTPS cookies designed to work seamlessly on iOS Safari, Android Chrome, and desktop browsers.',
        'Card and UPI details are processed directly by PCI-compliant payment gateways (Razorpay and Stripe) and never touch RandomVibz servers.',
        'Personal email addresses and identifiers are never exposed to random strangers during matching or calls.',
      ],
    },
    {
      title: '4. Your Data Rights & Grievance Contact',
      items: [
        'You can update your display name, hide country/language visibility, export your summary JSON, or permanently delete/anonymize your account anytime in Settings.',
        'For privacy requests or data grievances, email support@randomvibz.com.',
      ],
    },
  ];

  return (
    <PageTransition className="max-w-4xl mx-auto space-y-8">
      <div className="text-center space-y-3">
        <GlassBadge tone="cream">Last updated: December 24, 2026</GlassBadge>
        <h1 className="font-display text-4xl font-bold text-ink">Privacy Policy</h1>
        <p className="text-ink-secondary max-w-2xl mx-auto">
          How RandomVibz protects anonymous guests, handles Turnstile &amp; optional Mail ID OTP, and safeguards data on randomvibz.com.
        </p>
      </div>

      <div className="space-y-5">
        {sections.map((section) => (
          <GlassCard key={section.title} variant="default" padding="lg" className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-ink">{section.title}</h2>
            <ul className="list-disc list-inside space-y-2 text-sm text-ink-secondary leading-relaxed">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </GlassCard>
        ))}
      </div>

      <GlassCard variant="cream" padding="md" className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-ink">
          Manage privacy toggles or contact <a href="mailto:support@randomvibz.com" className="font-semibold underline text-accent-700 dark:text-accent-300">support@randomvibz.com</a>.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link to="/refund-policy" className="btn-secondary px-4 py-2 text-sm">
            Refund Policy
          </Link>
          <Link to="/settings" className="btn-secondary px-4 py-2 text-sm">
            Manage Privacy &amp; Account
          </Link>
        </div>
      </GlassCard>
    </PageTransition>
  );
}
