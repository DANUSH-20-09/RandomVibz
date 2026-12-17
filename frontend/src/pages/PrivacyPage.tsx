import { Link } from 'react-router-dom';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

export function PrivacyPage() {
  const sections = [
    {
      title: '1. Information We Collect',
      items: [
        'Google Account Sign-In profile data (verified email, Google subject ID, display name, and avatar URL).',
        'Date of birth and 18+ eligibility confirmation recorded during onboarding.',
        'Optional profile preferences you choose to share: display name, short bio, country, language, and visibility settings.',
        'Real-time chat session metadata, active queue status, reports, block relationships, and verified subscription transactions.',
      ],
    },
    {
      title: '2. Audio, Video & Text Handling',
      items: [
        'Live WebRTC audio and video streams are peer-to-peer / TURN-relayed in transit and are NEVER recorded or stored by RandomVibz.',
        'RandomVibz does not include screen sharing, file sharing, chat file uploads, or browser screenshot tools.',
        'Text chat messages are transmitted transiently for active sessions and subject to platform abuse & retention controls.',
      ],
    },
    {
      title: '3. Security & Access Controls',
      items: [
        'Sessions use signed HttpOnly authentication cookies over HTTPS/WSS in production.',
        'Payment card details are processed directly by verified third-party gateways (Stripe and optional Razorpay) and never touch RandomVibz database storage.',
        'Private user emails and account identifiers are never exposed to random chat partners.',
      ],
    },
    {
      title: '4. Your Data Rights',
      items: [
        'You can update your profile privacy controls (hide country or language, toggle random matching) anytime inside Settings.',
        'You can export your account summary JSON or permanently delete/anonymize your account from Settings.',
      ],
    },
  ];

  return (
    <PageTransition className="max-w-4xl mx-auto space-y-8">
      <div className="text-center space-y-3">
        <GlassBadge tone="cream">Last updated: December 17, 2026</GlassBadge>
        <h1 className="font-display text-4xl font-bold text-ink">Privacy Policy</h1>
        <p className="text-ink-secondary max-w-2xl mx-auto">
          How RandomVibz collects, safeguards, and limits personal information on randomvibz.com.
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
          Manage your profile visibility or delete your account anytime inside Settings.
        </p>
        <Link to="/settings" className="btn-secondary px-5 py-2.5 text-sm">
          Manage Privacy &amp; Account
        </Link>
      </GlassCard>
    </PageTransition>
  );
}
