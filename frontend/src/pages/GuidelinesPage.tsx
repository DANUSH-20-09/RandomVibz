import { Link } from 'react-router-dom';
import { Heart, ShieldAlert, Lock, CheckCircle2, MessageSquare, Video } from 'lucide-react';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

const GUIDELINE_SECTIONS = [
  {
    title: 'Respect & Kindness',
    icon: Heart,
    rules: [
      'Treat every participant with basic human respect. No harassment, bullying, hate speech, or intimidation.',
      'Do not encourage self-harm, threaten violence, or share personal information without consent.',
      'Use Next immediately if a conversation is not a good fit.',
    ],
  },
  {
    title: '18+ Eligibility & Lawful Use',
    icon: ShieldAlert,
    rules: [
      'Users must be at least 18 years old. Any underage account or violation results in immediate suspension.',
      'No nudity, sexually explicit content, exploitation, scams, drugs, or illegal activity.',
      'Impersonation, automated spam bots, or multiple accounts used to evade bans are strictly prohibited.',
    ],
  },
  {
    title: 'Privacy & Account Protection',
    icon: Lock,
    rules: [
      'Never ask strangers for phone numbers, home addresses, financial details, or login links.',
      'Do not record or photograph another person without explicit consent. Note that no browser tool can block third-party OS screen captures.',
      'Screen sharing and file transfers are intentionally unsupported on RandomVibz.',
    ],
  },
  {
    title: 'Live Video & Text Standards',
    icon: Video,
    rules: [
      'Keep your live camera focused cleanly on yourself when enabled; never display prohibited imagery.',
      'Keep text messages conversational and free from malicious links or unsolicited promotions.',
      'Review our full blocking and reporting controls anytime.',
    ],
  },
];

export function GuidelinesPage() {
  return (
    <PageTransition className="max-w-4xl mx-auto space-y-8">
      <div className="text-center space-y-3">
        <GlassBadge tone="accent">Last updated: December 17, 2026</GlassBadge>
        <h1 className="font-display text-4xl font-bold text-ink">Community Guidelines</h1>
        <p className="text-ink-secondary max-w-2xl mx-auto">
          RandomVibz thrives when every user treats the person on the other side with dignity and respect.
        </p>
      </div>

      <div className="grid gap-5">
        {GUIDELINE_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          return (
            <GlassCard key={sec.title} variant="default" padding="lg" className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-cream dark:bg-slate-800/80 border border-border flex items-center justify-center">
                  <Icon className="w-5 h-5 text-accent-600 dark:text-accent-400" aria-hidden="true" />
                </span>
                <h2 className="font-display text-xl font-semibold text-ink">{sec.title}</h2>
              </div>
              <ul className="space-y-2.5 text-sm text-ink-secondary">
                {sec.rules.map((rule) => (
                  <li key={rule} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-accent-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-relaxed">{rule}</span>
                  </li>
                ))}
              </ul>
            </GlassCard>
          );
        })}
      </div>

      <GlassCard variant="cream" padding="md" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <MessageSquare className="w-5 h-5 text-accent-600" />
          <p className="text-sm text-ink font-medium">
            Review moderation controls, blocking tools, and reporting features at any time.
          </p>
        </div>
        <Link to="/safety" className="btn-primary px-5 py-2.5 text-sm">
          Trust &amp; Reporting
        </Link>
      </GlassCard>
    </PageTransition>
  );
}
