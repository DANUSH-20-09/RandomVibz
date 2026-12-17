import { Link } from 'react-router-dom';
import { Camera, Wifi, Shield, CreditCard, ArrowRight } from 'lucide-react';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

const TOPICS = [
  {
    icon: Camera,
    title: 'Camera & Microphone Permissions',
    tips: [
      'Ensure your browser site settings allow Camera and Microphone access on randomvibz.com.',
      'Close other apps that may be locking your webcam, then click Retry Device Check.',
      'On iPhone Safari & Android Chrome, keep the tab active during WebRTC setup.',
    ],
  },
  {
    icon: Wifi,
    title: 'Video Connectivity & TURN Relays',
    tips: [
      'RandomVibz uses WebRTC plus authenticated STUN and TURN servers to connect behind firewalls and mobile networks.',
      'If a call drops on network switch, the status indicator transitions through Reconnecting automatically.',
    ],
  },
  {
    icon: Shield,
    title: 'Matching & Trust Controls',
    tips: [
      'Video Chat and Text Chat maintain strictly separate matching queues.',
      'Clicking Next immediately closes your current room and places you into a fresh search.',
      'Blocking a partner prevents rematching permanently in both directions.',
    ],
  },
  {
    icon: CreditCard,
    title: 'Membership & Billing',
    tips: [
      'RandomVibz uses a single membership plan verified directly with Stripe or Razorpay on our backend.',
      'Manage renewal or cancellation anytime in your Subscription page.',
    ],
  },
];

export function HelpPage() {
  return (
    <PageTransition className="max-w-5xl mx-auto space-y-8">
      <div className="text-center space-y-3">
        <GlassBadge tone="accent">Support Center</GlassBadge>
        <h1 className="font-display text-4xl font-bold text-ink">Help & Troubleshooting</h1>
        <p className="text-ink-secondary max-w-2xl mx-auto">
          Quick answers for permissions, matching queues, call quality, and membership management.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {TOPICS.map((topic) => {
          const Icon = topic.icon;
          return (
            <GlassCard key={topic.title} variant="default" interactive padding="lg" className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-accent-50 dark:bg-white/10 border border-accent-200/80 dark:border-white/15 flex items-center justify-center">
                  <Icon className="w-5 h-5 text-accent-600 dark:text-indigo-300" />
                </span>
                <h2 className="font-display text-lg font-semibold text-ink">{topic.title}</h2>
              </div>
              <ul className="list-disc list-inside space-y-2 text-sm text-ink-secondary leading-relaxed">
                {topic.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </GlassCard>
          );
        })}
      </div>

      <GlassCard variant="cream" padding="lg" className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-lg font-semibold text-ink">Explore trust &amp; moderation controls</h3>
          <p className="text-sm text-ink-secondary">
            Review how blocking, reporting, and 18+ checks work across RandomVibz.
          </p>
        </div>
        <Link to="/safety" className="btn-primary px-5 py-2.5 text-sm">
          <span>Trust &amp; Reporting</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </GlassCard>
    </PageTransition>
  );
}
