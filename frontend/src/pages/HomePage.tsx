import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { ChatEntryPortal } from '../components/ChatEntryPortal';
import { GlassCard, GlassBadge, LazyAmbientGlassScene, PageTransition } from '../components/ui';

const FAQS = [
  {
    q: 'How does interest & language matching work?',
    a: 'Add topic tags (like telugu, music, gaming) and select your language before clicking Video or Text. RandomVibz prioritizes partners with matching tags in your chosen mode queue without mixing Video and Text users.',
  },
  {
    q: 'Do I have to sign up to start Video or Text chat?',
    a: 'No sign-up page is required to chat. Toggle the 18+ confirmation and click Text or Video to start immediately. Google Sign-In is optional if you want a saved profile or RandomVibz Plus membership.',
  },
  {
    q: 'What does clicking Next or pressing Esc do?',
    a: 'It immediately closes your current call or text session, cleans up WebRTC peer connections, and enters you back into the matching queue for someone new.',
  },
  {
    q: 'Is RandomVibz moderated and safe?',
    a: 'Screen sharing, file sharing, and call recording are permanently excluded. Every chat includes one-tap Block and Report buttons that immediately disconnect and block rematching.',
  },
];

export function HomePage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <PageTransition className="relative space-y-12 pb-8">
      <div className="relative rounded-4xl overflow-hidden py-4 sm:py-8">
        <LazyAmbientGlassScene variant="hero" />
        <div className="relative z-10 px-2 sm:px-4">
          <ChatEntryPortal />
        </div>
      </div>

      {/* Frequently Asked Questions */}
      <section className="max-w-3xl mx-auto space-y-5">
        <div className="text-center space-y-2">
          <GlassBadge tone="cream">FAQ</GlassBadge>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="space-y-2.5">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <GlassCard key={faq.q} variant="cream" interactive padding="none" className="overflow-hidden">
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
                  <div className="px-6 pb-4 text-xs sm:text-sm text-ink-secondary leading-relaxed border-t border-border/60 pt-3">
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
