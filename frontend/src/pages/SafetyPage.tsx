import { Link } from 'react-router-dom';
import { Shield, Flag, Ban, FastForward, UserCheck, Lock, EyeOff } from 'lucide-react';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

const SAFETY_PILLARS = [
  {
    icon: Flag,
    title: 'Report Abuse in Session',
    description:
      'Report harassment, threats, nudity, underage behavior, or spam directly from any video call or text chat. Moderation staff review reports cleanly.',
  },
  {
    icon: Ban,
    title: 'Instant Two-Way Block',
    description:
      'Blocking a partner immediately ends the active session and prevents the two accounts from matching again in either direction.',
  },
  {
    icon: FastForward,
    title: 'Immediate Next Control',
    description:
      'Leave an uncomfortable conversation with a single tap on Next or End without explanation.',
  },
  {
    icon: UserCheck,
    title: 'Mandatory 18+ Verification',
    description:
      'Every Google account completes an 18+ date-of-birth and Terms verification check before matching unlocks.',
  },
  {
    icon: Lock,
    title: 'Encrypted Real-Time Transport',
    description:
      'HTTPS, WSS, and WebRTC DTLS-SRTP protect transport security. Video and audio streams are never recorded or stored.',
  },
  {
    icon: EyeOff,
    title: 'Privacy by Exclusion',
    description:
      'RandomVibz permanently excludes screen sharing, file transfers, and screenshot capture buttons, though no browser app can prevent OS-level captures by third parties.',
  },
];

export function SafetyPage() {
  return (
    <PageTransition className="max-w-5xl mx-auto space-y-10">
      <div className="text-center space-y-4">
        <GlassBadge tone="success" dot>
          RandomVibz Trust &amp; Moderation
        </GlassBadge>
        <h1 className="font-display text-4xl sm:text-5xl font-bold text-ink">
          Designed around <span className="text-gradient">respect &amp; control</span>
        </h1>
        <p className="text-ink-secondary max-w-2xl mx-auto leading-relaxed">
          Clear moderation controls keep spontaneous one-to-one video and text conversations respectful for adult users worldwide.
        </p>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        {SAFETY_PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <GlassCard key={item.title} variant="cream" interactive padding="md" className="space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-white/90 dark:bg-slate-800/90 border border-white dark:border-white/15 shadow-glass-sm flex items-center justify-center">
                <Icon className="w-5 h-5 text-accent-500 dark:text-accent-400" aria-hidden="true" />
              </div>
              <h2 className="font-display text-lg font-semibold text-ink">{item.title}</h2>
              <p className="text-sm text-ink-secondary leading-relaxed">{item.description}</p>
            </GlassCard>
          );
        })}
      </div>

      <GlassCard variant="cream" padding="lg" className="flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
            <Shield className="w-4 h-4 text-accent-600" />
            <span>See the full rules or report an issue</span>
          </div>
          <p className="text-sm text-ink-secondary max-w-xl">
            Manage blocked accounts inside Settings or use in-session Report &amp; Block controls during any chat.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 shrink-0">
          <Link to="/guidelines" className="btn-secondary px-5 py-2.5 text-sm">
            Community Guidelines
          </Link>
          <Link to="/settings" className="btn-primary px-5 py-2.5 text-sm">
            Account Settings
          </Link>
        </div>
      </GlassCard>
    </PageTransition>
  );
}
