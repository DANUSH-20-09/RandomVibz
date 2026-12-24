import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Video, MessageSquare } from 'lucide-react';
import { ChatEntryPortal, PlatformFeatureCards } from '../components/ChatEntryPortal';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

const FAQS = [
  {
    q: 'How do Language-Smart Queues and Vibe Tags work?',
    a: 'Select a spoken language like Telugu, Hindi, Tamil, English, or Spanish and add custom topic tags such as music, coding, or cinema. RandomVibz prioritizes partners inside the same mode and language queue who share your vibes.',
  },
  {
    q: 'Can I launch Video or Text chat without registering?',
    a: 'Yes. Confirm that you are 18+ right inside the quick-start portal, pass the lightweight Cloudflare Turnstile check, and enter Video or Text immediately as an anonymous guest. Mail ID verification is used exclusively inside Membership for RandomVibz Plus passes.',
  },
  {
    q: 'How do Next, End Call, and mode switching work?',
    a: 'Clicking Next or pressing Esc closes your current room immediately, tears down media connections cleanly, and pairs you with someone new. Video and Text queues never mix.',
  },
  {
    q: 'What comes with RandomVibz Plus membership?',
    a: 'RandomVibz Plus provides a verified Plus badge during sessions, elevated profile card styling, enhanced video quality constraints where supported, and access to the verified Girls-Only matching filter.',
  },
];

export function HomePage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <PageTransition className="relative space-y-20 sm:space-y-24 pb-12">
      {/* Scenic Airy Hero Section over Live Wind & Flying Birds Backdrop */}
      <section className="relative min-h-[calc(100vh-8.5rem)] flex flex-col justify-between items-center pt-4 sm:pt-8 pb-4">
        {/* Centered Headline + Subheadline Floating in Open Sky */}
        <div className="relative z-10 w-full max-w-4xl mx-auto text-center space-y-5 px-2">
          <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-[62px] tracking-[-0.03em] leading-[1.06] text-ink">
            Meet Someone New.
            <br />
            Anywhere. Anytime.
          </h1>
          <p className="text-sm sm:text-lg text-ink-secondary max-w-xl mx-auto leading-relaxed">
            Discover new people around the world through live one-to-one video conversations and real-time text chat — no sign-up required.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <a
              href="#quick-start-portal"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-b from-accent-500 to-accent-600 text-white font-display font-semibold text-sm sm:text-base shadow-accent-soft hover:from-accent-600 hover:to-accent-700 hover:-translate-y-0.5 transition-all"
            >
              <Video className="w-4 h-4" />
              <span>Start for free</span>
            </a>
            <Link
              to="/chat/text"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white/80 dark:bg-slate-800/80 backdrop-blur-md border border-white/90 dark:border-white/15 text-ink font-display font-medium text-sm sm:text-base shadow-glass-sm hover:bg-white dark:hover:bg-slate-800 transition-all"
            >
              <MessageSquare className="w-4 h-4 text-accent-500 dark:text-accent-400" />
              <span>Try Text Chat</span>
            </Link>
          </div>

          {/* Gently Bobbing Floating Collaborator / Status Badges */}
          <div aria-hidden="true" className="hidden md:block pointer-events-none">
            <div className="animate-float absolute left-2 lg:left-6 top-44 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#5487c9] text-white text-xs font-semibold shadow-glass">
              <span>Live Video</span>
              <svg className="w-3.5 h-3.5 -mr-1 -mt-2 text-[#5487c9]" viewBox="0 0 16 16" fill="currentColor">
                <path d="M1 1l13 5-5.5 2L6 13.5 1 1z" />
              </svg>
            </div>
            <div className="animate-float-slow absolute right-2 lg:right-6 top-48 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#e3a726] text-white text-xs font-semibold shadow-glass">
              <svg className="w-3.5 h-3.5 -ml-1 -mt-2 text-[#e3a726] -scale-x-100" viewBox="0 0 16 16" fill="currentColor">
                <path d="M1 1l13 5-5.5 2L6 13.5 1 1z" />
              </svg>
              <span>Instant Match</span>
            </div>
          </div>
        </div>

        {/* Bottom-Centered Frosted White Glass Quick Start Card Floating Over the Horizon */}
        <div id="quick-start-portal" className="relative z-10 w-full mt-8 sm:mt-10 px-1 sm:px-4">
          <ChatEntryPortal compact />
        </div>
      </section>

      {/* Platform Highlights Below the Scenic Horizon */}
      <section className="max-w-5xl mx-auto space-y-7 relative z-10 px-1 sm:px-2">
        <div className="flex justify-center">
          <div className="text-center space-y-2 px-6 py-4 rounded-3xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-white/85 dark:border-white/15 shadow-glass-sm">
            <GlassBadge tone="accent">Designed for RandomVibz</GlassBadge>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink">
              Spontaneous 1:1 Chat, Done Thoughtfully
            </h2>
            <p className="text-xs sm:text-sm text-ink-secondary max-w-xl mx-auto">
              Strict language queues, live mode switching, and zero clutter.
            </p>
          </div>
        </div>
        <PlatformFeatureCards />
      </section>

      {/* Answers & Platform Details */}
      <section className="max-w-3xl mx-auto space-y-7 relative z-10 px-1 sm:px-2">
        <div className="flex justify-center">
          <div className="text-center space-y-2 px-6 py-4 rounded-3xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-white/85 dark:border-white/15 shadow-glass-sm">
            <GlassBadge tone="accent">Quick Guide</GlassBadge>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink">
              Before You Start Vibing
            </h2>
          </div>
        </div>

        <div className="space-y-3">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <GlassCard
                key={faq.q}
                variant="default"
                interactive
                padding="none"
                className="overflow-hidden bg-white/85 dark:bg-slate-900/80 backdrop-blur-xl"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left"
                >
                  <span className="font-display font-semibold text-sm sm:text-base text-ink">{faq.q}</span>
                  <ChevronDown
                    className={`w-5 h-5 text-ink-secondary shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-accent-600' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-4 text-xs sm:text-sm text-ink-secondary leading-relaxed border-t border-white/70 dark:border-white/10 pt-3">
                    {faq.a}
                  </div>
                )}
              </GlassCard>
            );
          })}
        </div>
      </section>
    </PageTransition>
  );
}
