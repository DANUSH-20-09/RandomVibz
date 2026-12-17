import { Link } from 'react-router-dom';
import { Globe, Video, ShieldCheck, Layers } from 'lucide-react';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

export function AboutPage() {
  const pillars = [
    {
      icon: Video,
      title: 'Purpose-Built 1:1 Media',
      description: 'Low-latency WebRTC peer-to-peer calling backed by authenticated TURN relays and strict clean disconnect lifecycle.',
    },
    {
      icon: Layers,
      title: 'Separated Mode Queues',
      description: 'Dedicated queues isolate Video Chat and Text Chat so every participant lands in the exact medium they chose.',
    },
    {
      icon: ShieldCheck,
      title: 'Zero Distractions & High Trust',
      description: 'Google-only authentication, mandatory 18+ onboarding, and permanent exclusion of file sharing and screen sharing.',
    },
    {
      icon: Globe,
      title: 'Built for Every Screen',
      description: 'Light architectural design engineered seamlessly across desktop, Android Chrome, and iPhone Safari.',
    },
  ];

  return (
    <PageTransition className="max-w-5xl mx-auto space-y-10">
      <div className="text-center space-y-4">
        <GlassBadge tone="cream">About randomvibz.com</GlassBadge>
        <h1 className="font-display text-4xl sm:text-5xl font-bold text-ink">
          Calm, modern human connection
        </h1>
        <p className="text-ink-secondary max-w-2xl mx-auto leading-relaxed">
          RandomVibz pairs real people around the world for one-to-one video calls and instant text conversations without cluttered feeds, fake bots, or dark visual noise.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-5">
        {pillars.map((item) => {
          const Icon = item.icon;
          return (
            <GlassCard key={item.title} variant="default" interactive padding="lg" className="space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-accent-50 dark:bg-white/10 border border-accent-200 dark:border-white/15 flex items-center justify-center">
                <Icon className="w-5 h-5 text-accent-600 dark:text-indigo-300" />
              </div>
              <h2 className="font-display text-xl font-semibold text-ink">{item.title}</h2>
              <p className="text-sm text-ink-secondary leading-relaxed">{item.description}</p>
            </GlassCard>
          );
        })}
      </div>

      <GlassCard variant="elevated" padding="lg" className="text-center space-y-4">
        <h2 className="font-display text-2xl font-bold text-ink">Experience RandomVibz today</h2>
        <div className="flex flex-wrap justify-center gap-3">
          <Link to="/match" className="btn-primary px-6 py-3 text-sm">
            Choose Chat Mode
          </Link>
          <Link to="/membership" className="btn-secondary px-6 py-3 text-sm">
            Explore Membership
          </Link>
        </div>
      </GlassCard>
    </PageTransition>
  );
}
