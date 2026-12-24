import { useState, useEffect, KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Video,
  MessageSquare,
  Tag,
  X,
  Languages,
  Lock,
  Zap,
  Sparkles,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { GlassCard } from './ui';
import { TurnstileWidget } from './TurnstileWidget';

const QUICK_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'te', label: 'Telugu' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ta', label: 'Tamil' },
  { code: 'es', label: 'Spanish' },
  { code: '', label: 'Global / Any' },
];

const FEATURE_TILES = [
  {
    icon: Languages,
    title: 'Language-Smart Queues',
    description: 'Pair with speakers of your chosen language, or keep Global Queue open.',
  },
  {
    icon: Tag,
    title: 'Vibe & Topic Tags',
    description: 'Add tags like music, cinema, or coding to match with shared interests first.',
  },
  {
    icon: Zap,
    title: 'Zero-Signup Switching',
    description: 'Confirm 18+ in one tap and jump between live Video and Text with no login wall.',
  },
  {
    icon: Lock,
    title: 'Private Ephemeral Rooms',
    description: 'Strict 1:1 sessions with instant Block, Report, zero file transfers, and no recording.',
  },
];

const TYPING_PROMPTS = [
  'Add vibes: telugu, late-night, gaming',
  'Pick a language & enter 1:1 Video or Text',
  'Skip anytime with Next — zero sign-up needed',
];

export function PlatformFeatureCards() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-left sm:text-center">
      {FEATURE_TILES.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.title}
            className="rounded-2xl bg-white/85 dark:bg-slate-900/80 backdrop-blur-xl border border-white/90 dark:border-white/15 p-5 shadow-glass space-y-2.5 hover:shadow-glass-md hover:-translate-y-0.5 hover:border-accent-300/70 transition-all"
          >
            <div className="sm:mx-auto w-9 h-9 rounded-xl bg-cream/95 dark:bg-slate-800/90 border border-white dark:border-white/15 shadow-glass-sm flex items-center justify-center">
              <Icon className="w-4 h-4 text-accent-500 dark:text-accent-400" aria-hidden="true" />
            </div>
            <h2 className="font-display text-sm font-bold text-ink">{item.title}</h2>
            <p className="text-xs text-ink-secondary leading-relaxed">{item.description}</p>
          </div>
        );
      })}
    </div>
  );
}

interface ChatEntryPortalProps {
  compact?: boolean;
}

/**
 * Direct no-signup entry portal styled as the floating frosted-glass hero card.
 */
export function ChatEntryPortal({ compact = false }: ChatEntryPortalProps) {
  const { isAuthenticated, user, isPlusActive, isMembershipSession, startGuestSession } = useAuth();
  const navigate = useNavigate();

  const [interests, setInterests] = useState<string[]>(['chat']);
  const [tagInput, setTagInput] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [language, setLanguage] = useState(user?.language || 'en');
  const [adultConfirmed, setAdultConfirmed] = useState(Boolean(user?.isAdult));
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [launchingMode, setLaunchingMode] = useState<'text' | 'video' | null>(null);
  const [error, setError] = useState('');
  const [typedText, setTypedText] = useState(TYPING_PROMPTS[0]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || inputFocused || tagInput) return;

    let phraseIndex = 0;
    let charIndex = 16;
    let deleting = false;

    const timer = window.setInterval(() => {
      const current = TYPING_PROMPTS[phraseIndex];
      if (!deleting) {
        charIndex++;
        if (charIndex >= current.length + 14) {
          deleting = true;
        }
      } else {
        charIndex--;
        if (charIndex <= 10) {
          deleting = false;
          phraseIndex = (phraseIndex + 1) % TYPING_PROMPTS.length;
        }
      }
      const sliceLen = Math.max(0, Math.min(current.length, charIndex));
      setTypedText(current.slice(0, sliceLen));
    }, 65);

    return () => window.clearInterval(timer);
  }, [inputFocused, tagInput]);

  const addInterest = (raw: string) => {
    const clean = raw.trim().toLowerCase().replace(/[^a-z0-9_ -]/g, '');
    if (!clean) return;
    setInterests((prev) => (prev.includes(clean) || prev.length >= 10 ? prev : [...prev, clean]));
  };

  const handleTagKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addInterest(tagInput);
      setTagInput('');
    } else if (e.key === 'Backspace' && !tagInput && interests.length > 0) {
      setInterests((prev) => prev.slice(0, -1));
    }
  };

  const handleEnterChat = async (mode: 'text' | 'video') => {
    setError('');
    if (!adultConfirmed) {
      setError('Please toggle the 18+ confirmation above to start chatting.');
      return;
    }

    const finalInterests = tagInput.trim()
      ? [...new Set([...interests, tagInput.trim().toLowerCase()])]
      : interests;

    setLaunchingMode(mode);
    const shouldVerifyAsGuest =
      !isAuthenticated ||
      !user?.isAdult ||
      (!user?.username?.startsWith('guest_') && !isPlusActive && !isMembershipSession);
    try {
      if (shouldVerifyAsGuest) {
        try {
          await startGuestSession({
            confirmAdult: true,
            acceptTerms: true,
            language: language || 'en',
            turnstileToken: turnstileToken || undefined,
          });
        } catch (err) {
          const code = (err as Error & { code?: string })?.code;
          if (
            code === 'TURNSTILE_REQUIRED' ||
            code === 'TURNSTILE_FAILED' ||
            code === 'TURNSTILE_NOT_CONFIGURED' ||
            code === 'RATE_LIMIT_EXCEEDED'
          ) {
            setError(err instanceof Error ? err.message : 'Please complete the human check first.');
            setTurnstileResetKey((k) => k + 1);
            setLaunchingMode(null);
            return;
          }
          // Allow chat room entry if backend is transiently waking from sleep
        }
      }

      const params = new URLSearchParams({ autostart: '1' });
      if (language) params.set('lang', language);
      if (finalInterests.length > 0) params.set('interests', finalInterests.join(','));

      navigate(mode === 'video' ? `/chat/video?${params}` : `/chat/text?${params}`);
    } catch {
      const params = new URLSearchParams({ autostart: '1' });
      if (language) params.set('lang', language);
      if (finalInterests.length > 0) params.set('interests', finalInterests.join(','));
      navigate(mode === 'video' ? `/chat/video?${params}` : `/chat/text?${params}`);
    }
  };

  return (
    <GlassCard
      variant="elevated"
      padding={compact ? 'md' : 'lg'}
      className={cnCard(compact)}
    >
      {!compact && (
        <div className="space-y-2.5 text-center">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-ink tracking-tight">
            Pick Your Conversation Mode
          </h1>
          <p className="text-sm sm:text-base text-ink-secondary max-w-md mx-auto leading-relaxed">
            Jump straight into one-to-one Video or isolated Text rooms filtered by spoken language and vibe tags.
          </p>
        </div>
      )}

      {/* Interest Tags Pill Input + Animated Prompt Preview + Language Picker */}
      <div className="space-y-2.5">
        <div className="relative flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-[18px] bg-white/90 dark:bg-slate-900/80 backdrop-blur-md border border-white/90 dark:border-white/15 shadow-glass-sm focus-within:border-accent-400 focus-within:bg-white dark:focus-within:bg-slate-900 focus-within:ring-4 focus-within:ring-accent-500/15 transition-all">
          <Tag className="w-4 h-4 text-accent-500 dark:text-accent-400 shrink-0" aria-hidden="true" />

          {interests.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-accent-100 dark:bg-accent-500/25 text-accent-800 dark:text-accent-200 text-xs font-medium"
            >
              <span>{tag}</span>
              <button
                type="button"
                aria-label={`Remove interest ${tag}`}
                onClick={() => setInterests((prev) => prev.filter((t) => t !== tag))}
                className="hover:text-ink"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}

          <div className="relative flex-1 min-w-[160px] flex items-center">
            <input
              type="text"
              value={tagInput}
              onFocus={() => setInputFocused(true)}
              onBlur={() => setInputFocused(false)}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={handleTagKeyDown}
              placeholder={inputFocused ? 'Add vibes + Enter (e.g. telugu, coding)…' : ''}
              aria-label="Add matching interests"
              className="w-full bg-transparent text-sm text-ink placeholder:text-ink-secondary/70 focus:outline-none py-1"
            />
            {!tagInput && !inputFocused && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 flex items-center text-xs sm:text-sm text-ink-secondary/80 truncate max-w-full"
              >
                {typedText}
                <span className="ml-0.5 inline-block w-[2px] h-4 bg-ink animate-pulse" />
              </span>
            )}
          </div>

          <select
            aria-label="Preferred language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-xl bg-cream/95 dark:bg-slate-800/90 border border-white/85 dark:border-white/15 shadow-glass-sm px-2.5 py-1.5 text-xs font-semibold text-ink focus:outline-none focus:border-accent-500"
          >
            {QUICK_LANGUAGES.map((l) => (
              <option key={l.code || 'any'} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        {/* Bottom Controls Strip: 18+ Switch + Quick Launch [Text] / [Video] */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div
            className={`flex items-center gap-2.5 px-3.5 py-2 rounded-2xl border transition-all ${
              error && !adultConfirmed
                ? 'bg-red-50/90 dark:bg-rose-950/75 border-red-300 dark:border-rose-500/40'
                : 'bg-cream/90 dark:bg-slate-800/80 border-white/85 dark:border-white/15 shadow-glass-sm'
            }`}
          >
            <button
              type="button"
              role="switch"
              aria-checked={adultConfirmed}
              aria-label="Confirm I am 18 or older and accept the User Agreement"
              onClick={() => {
                setAdultConfirmed((v) => !v);
                setError('');
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                adultConfirmed ? 'bg-accent-500' : 'bg-cement-400 dark:bg-slate-600'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                  adultConfirmed ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
            <span className="text-xs text-ink text-left leading-snug">
              I confirm <strong>18+</strong> &amp; accept{' '}
              <Link to="/terms" className="text-accent-700 dark:text-accent-300 font-semibold hover:underline">
                User Agreement
              </Link>
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              disabled={launchingMode !== null}
              onClick={() => handleEnterChat('text')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full border border-white/90 dark:border-white/15 bg-white/90 dark:bg-slate-800/85 backdrop-blur-md text-ink font-display font-bold text-sm shadow-glass-sm hover:bg-white dark:hover:bg-slate-800 hover:border-accent-300 transition-all disabled:opacity-60"
            >
              {launchingMode === 'text' ? (
                <Loader2 className="w-4 h-4 animate-spin text-accent-500" />
              ) : (
                <MessageSquare className="w-4 h-4 text-accent-500" />
              )}
              <span>Text</span>
            </button>

            <button
              type="button"
              disabled={launchingMode !== null}
              onClick={() => handleEnterChat('video')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-b from-accent-500 to-accent-600 text-white font-display font-bold text-sm shadow-accent-soft hover:from-accent-600 hover:to-accent-700 hover:-translate-y-0.5 transition-all disabled:opacity-60"
            >
              {launchingMode === 'video' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Video className="w-4 h-4" />
              )}
              <span>Video</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {(!isAuthenticated ||
          !user?.isAdult ||
          (!user?.username?.startsWith('guest_') && !isPlusActive && !isMembershipSession)) && (
          <TurnstileWidget
            appearance="interaction-only"
            size="flexible"
            resetKey={turnstileResetKey}
            onToken={setTurnstileToken}
            className="pt-1"
          />
        )}

        {error && (
          <p role="alert" className="text-xs font-medium text-red-700 dark:text-rose-400 text-center">
            {error}
          </p>
        )}
      </div>

      {!compact && <PlatformFeatureCards />}

      {/* Optional Plus Link Row (free users never prompted to log in) */}
      <div className="pt-2 border-t border-white/80 dark:border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
        <Link to="/membership" className="inline-flex items-center gap-1.5 font-medium text-accent-700 dark:text-accent-300 hover:underline">
          <Sparkles className="w-3.5 h-3.5 text-accent-500 dark:text-accent-400" />
          <span>Explore RandomVibz Plus (Badge &amp; Girls-Only Filter)</span>
        </Link>
        <span className="text-[11px] text-ink-muted">
          Anonymous human check via Cloudflare Turnstile
        </span>
      </div>
    </GlassCard>
  );
}

function cnCard(compact: boolean): string {
  return compact
    ? 'max-w-2xl mx-auto space-y-3 rounded-[22px] bg-white/85 dark:bg-slate-900/80 backdrop-blur-2xl border border-white/90 dark:border-white/15 shadow-glass-lg'
    : 'max-w-3xl mx-auto space-y-6 rounded-[22px] bg-white/85 dark:bg-slate-900/80 backdrop-blur-2xl border border-white/90 dark:border-white/15 shadow-glass-lg';
}
