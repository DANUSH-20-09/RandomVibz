import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Video,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  Globe,
  Check,
  ChevronDown,
  Lock,
  ArrowRight,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import {
  GlassCard,
  GlassBadge,
  LazyAmbientGlassScene,
  PageTransition,
} from '../components/ui';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Continue with Google',
    description:
      'Sign in securely with Google and complete a quick one-time 18+ age check to enter the community.',
    icon: UserCheck,
  },
  {
    step: '02',
    title: 'Pick Video or Text',
    description:
      'Choose random one-to-one video calls or real-time text chat. Video and text queues stay strictly separate.',
    icon: Video,
  },
  {
    step: '03',
    title: 'Connect & Skip Anytime',
    description:
      'Talk one-to-one across the globe, press Next anytime to meet someone new, or Block & Report with one tap.',
    icon: RefreshCw,
  },
];

const PLATFORM_FEATURES = [
  {
    title: 'One-to-One Video Calls',
    description:
      'Direct WebRTC audio and video streams backed by TURN relay infrastructure for cross-network reliability.',
    icon: Video,
  },
  {
    title: 'Isolated Real-Time Text',
    description:
      'Instant messaging with clear timestamps, delivery state, and clean conversation resets between matches.',
    icon: MessageSquare,
  },
  {
    title: 'Smart Global Queue',
    description:
      'Strict mode isolation prevents duplicates, blocks self-matching, and avoids repeating recent partners when alternatives exist.',
    icon: Globe,
  },
  {
    title: 'Built-In User Safety',
    description:
      'No screen sharing, no file attachments, zero call recording, and instant block or report actions from any session.',
    icon: ShieldCheck,
  },
];

const FAQS = [
  {
    q: 'How do I create a RandomVibz account?',
    a: 'Use Continue with Google to sign in without managing extra passwords, then confirm you are 18 or older to activate chatting.',
  },
  {
    q: 'Are video and text chat matching queues separate?',
    a: 'Yes. Video Chat users are matched exclusively with other Video Chat users, and Text Chat users are matched exclusively with Text Chat users.',
  },
  {
    q: 'What happens when I click Next?',
    a: 'Your active call or chat ends immediately, peer connections and local/remote streams disconnect cleanly, and you re-enter the queue for a fresh match.',
  },
  {
    q: 'Does RandomVibz support screen sharing or file transfers?',
    a: 'No. Screen sharing, file transfers, and website screenshot tools are permanently excluded to protect user safety and privacy.',
  },
  {
    q: 'Is my video call recorded or stored?',
    a: 'No. RandomVibz never records or stores your live camera or microphone audio/video streams.',
  },
];

export function HomePage() {
  const { isAuthenticated } = useAuth();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [previewMode, setPreviewMode] = useState<'video' | 'text'>('video');

  const startHref = isAuthenticated ? '/match' : '/signup';

  return (
    <PageTransition className="space-y-20 pb-8">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden rounded-4xl glass-strong px-6 py-14 sm:px-10 sm:py-20 lg:px-14">
        <LazyAmbientGlassScene variant="hero" />

        <div className="relative z-10 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <GlassBadge tone="cream" dot pulseDot>
              18+ Global Random Communication · randomvibz.com
            </GlassBadge>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-extrabold leading-[1.08] text-ink text-balance">
              Meet Someone New. Anywhere. Anytime.
            </h1>

            <p className="text-base sm:text-lg text-ink-secondary max-w-2xl leading-relaxed">
              Discover new people around the world through random one-to-one video conversations and instant text chat.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link to={startHref} className="btn-primary px-7 py-3.5 text-base">
                <span>Start Chatting</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link to="/membership" className="btn-secondary px-7 py-3.5 text-base">
                <Sparkles className="w-4 h-4 text-accent-600" aria-hidden="true" />
                <span>Explore Premium</span>
              </Link>
              {!isAuthenticated && (
                <Link to="/login" className="btn-ghost px-4 py-3 text-sm font-medium text-ink">
                  Join Now →
                </Link>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-3 text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-accent-600" />
                Google Sign-In Only
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-accent-600" />
                No Screen or File Sharing
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-accent-600" />
                Cross-Device Responsive Web
              </span>
            </div>
          </div>

          {/* Interactive 3D Glass Preview Card (No fake metrics) */}
          <div className="lg:col-span-5">
            <GlassCard variant="elevated" interactive padding="md" className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Select Mode
                </span>
                <div className="inline-flex rounded-2xl bg-cement-50 p-1 border border-border">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('video')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                      previewMode === 'video'
                        ? 'bg-white text-ink shadow-sm'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    Video
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('text')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                      previewMode === 'text'
                        ? 'bg-white text-ink shadow-sm'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    Text
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-cream/90 border border-border p-5 space-y-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-white border border-border shadow-glass-sm flex items-center justify-center">
                    {previewMode === 'video' ? (
                      <Video className="w-6 h-6 text-accent-600" />
                    ) : (
                      <MessageSquare className="w-6 h-6 text-accent-600" />
                    )}
                  </div>
                  <div>
                    <p className="font-display font-semibold text-ink">
                      {previewMode === 'video' ? 'Random 1:1 Video Calling' : 'Random 1:1 Text Chat'}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {previewMode === 'video'
                        ? 'Camera preview, mute/camera toggles, Next & End controls'
                        : 'Isolated conversation room with timestamps & Next'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-white/90 border border-border py-2.5 px-2">
                    <p className="text-[11px] text-ink-secondary">Mode Queue</p>
                    <p className="text-xs font-semibold text-ink mt-0.5">
                      {previewMode === 'video' ? 'Video Only' : 'Text Only'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/90 border border-border py-2.5 px-2">
                    <p className="text-[11px] text-ink-secondary">Skip Control</p>
                    <p className="text-xs font-semibold text-ink mt-0.5">Instant Next</p>
                  </div>
                  <div className="rounded-xl bg-white/90 border border-border py-2.5 px-2">
                    <p className="text-[11px] text-ink-secondary">Safety</p>
                    <p className="text-xs font-semibold text-ink mt-0.5">Block & Report</p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <p className="text-xs text-ink-secondary">
                  Real one-to-one connections — never simulated.
                </p>
                <Link
                  to={isAuthenticated ? (previewMode === 'video' ? '/chat/video' : '/chat/text') : '/signup'}
                  className="text-xs font-semibold text-accent-700 hover:text-accent-600 whitespace-nowrap"
                >
                  Open Mode →
                </Link>
              </div>
            </GlassCard>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="space-y-8">
        <div className="max-w-2xl space-y-2">
          <GlassBadge tone="neutral">Simple Architecture</GlassBadge>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink">
            How RandomVibz works
          </h2>
          <p className="text-ink-secondary">
            Move seamlessly from sign-in to real conversation without unnecessary friction.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {HOW_IT_WORKS.map((item) => {
            const Icon = item.icon;
            return (
              <GlassCard key={item.step} variant="cream" interactive padding="lg" className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="w-11 h-11 rounded-2xl bg-white border border-border shadow-glass-sm flex items-center justify-center">
                    <Icon className="w-5 h-5 text-accent-600" aria-hidden="true" />
                  </span>
                  <span className="font-display text-sm font-semibold text-ink-secondary">
                    {item.step}
                  </span>
                </div>
                <h3 className="font-display text-xl font-semibold text-ink">{item.title}</h3>
                <p className="text-sm text-ink-secondary leading-relaxed">{item.description}</p>
              </GlassCard>
            );
          })}
        </div>
      </section>

      {/* FEATURES */}
      <section className="space-y-8">
        <div className="max-w-2xl space-y-2">
          <GlassBadge tone="accent">Core Platform</GlassBadge>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink">
            Built for live reliability across devices
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {PLATFORM_FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <GlassCard key={feat.title} variant="default" interactive padding="md" className="space-y-3">
                <div className="w-10 h-10 rounded-2xl bg-accent-50 border border-accent-200/70 flex items-center justify-center">
                  <Icon className="w-5 h-5 text-accent-600" aria-hidden="true" />
                </div>
                <h3 className="font-display text-lg font-semibold text-ink">{feat.title}</h3>
                <p className="text-sm text-ink-secondary leading-relaxed">{feat.description}</p>
              </GlassCard>
            );
          })}
        </div>
      </section>

      {/* PREMIUM MEMBERSHIP & SAFETY SECTION */}
      <section className="grid lg:grid-cols-2 gap-6 items-stretch">
        <GlassCard variant="cream" padding="lg" className="flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <GlassBadge tone="accent">
              <Sparkles className="w-3.5 h-3.5" />
              Single Simple Plan
            </GlassBadge>
            <h2 className="font-display text-3xl font-bold text-ink">
              RandomVibz Plus Membership
            </h2>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Core random video and text matching stays accessible to everyone. Upgrade with one clear membership for enhanced controls and profile polish.
            </p>
            <ul className="space-y-2.5 text-sm text-ink pt-1">
              {[
                'Premium profile badge & elevated white-glass card appearance',
                'Enhanced video quality where device & bandwidth support it',
                'Verified Girls-Only matching filter (with eligibility & consent safeguards)',
                'Secure backend-verified billing with instant cancel & renewal controls',
              ].map((benefit) => (
                <li key={benefit} className="flex items-start gap-2.5">
                  <span className="mt-0.5 w-5 h-5 rounded-full bg-accent-100 text-accent-700 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-2">
            <Link to="/membership" className="btn-primary px-6 py-3 text-sm">
              Explore Membership
            </Link>
          </div>
        </GlassCard>

        <GlassCard variant="elevated" padding="lg" className="flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <GlassBadge tone="success" dot>
              Safety & Privacy First
            </GlassBadge>
            <h2 className="font-display text-3xl font-bold text-ink">
              Your comfort stays in your hands
            </h2>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Every session gives you immediate Exit, Next, Mute, Camera Off, Block, and Report controls. Accounts require Google verification and strict 18+ confirmation.
            </p>
            <div className="grid sm:grid-cols-2 gap-3 pt-1">
              <div className="rounded-2xl bg-surface-secondary border border-border p-4">
                <p className="font-semibold text-sm text-ink">Instant Block Protection</p>
                <p className="text-xs text-ink-secondary mt-1">
                  Blocking immediately terminates the active call or chat and prevents future rematches in both directions.
                </p>
              </div>
              <div className="rounded-2xl bg-surface-secondary border border-border p-4">
                <p className="font-semibold text-sm text-ink">Zero File & Screen Risks</p>
                <p className="text-xs text-ink-secondary mt-1">
                  No unknown file downloads, chat attachments, or browser screen-sharing surfaces exist anywhere in RandomVibz.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link to="/safety" className="btn-secondary px-5 py-2.5 text-sm">
              Safety Center
            </Link>
            <Link to="/guidelines" className="btn-ghost px-4 py-2.5 text-sm">
              Community Guidelines
            </Link>
          </div>
        </GlassCard>
      </section>

      {/* FAQ */}
      <section className="max-w-3xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <GlassBadge tone="neutral">Questions</GlassBadge>
          <h2 className="font-display text-3xl font-bold text-ink">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <GlassCard key={faq.q} variant="default" padding="none" className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left"
                >
                  <span className="font-display font-semibold text-base text-ink">{faq.q}</span>
                  <ChevronDown
                    className={`w-5 h-5 text-ink-secondary shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-accent-600' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-sm text-ink-secondary leading-relaxed border-t border-border/60 pt-3">
                    {faq.a}
                  </div>
                )}
              </GlassCard>
            );
          })}
        </div>
      </section>

      {/* FINAL CTA */}
      <section>
        <GlassCard variant="cream" padding="lg" className="text-center space-y-5">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink">
            Ready to start a real conversation?
          </h2>
          <p className="text-sm sm:text-base text-ink-secondary max-w-xl mx-auto">
            Join with Google in seconds and choose between one-to-one video calling or real-time text chat.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to={startHref} className="btn-primary px-7 py-3 text-sm">
              Start Chatting
            </Link>
            <Link to="/contact" className="btn-secondary px-6 py-3 text-sm">
              Contact Us
            </Link>
          </div>
        </GlassCard>
      </section>
    </PageTransition>
  );
}
