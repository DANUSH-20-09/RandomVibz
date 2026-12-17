import { useState, KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Video,
  MessageSquare,
  Tag,
  X,
  Target,
  ShieldCheck,
  Globe,
  Zap,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { GlassCard } from './ui';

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
    icon: Target,
    title: 'Interest-Based Matching',
    description: 'Add topics & language tags to meet people who share your vibe.',
  },
  {
    icon: ShieldCheck,
    title: 'Active Moderation',
    description: 'Instant Block, Report & 18+ safety rules keep every conversation respectful.',
  },
  {
    icon: Globe,
    title: 'Global Community',
    description: 'Real-time one-to-one connections across devices and regions worldwide.',
  },
  {
    icon: Zap,
    title: 'Instant Start — No Sign-Up',
    description: 'Confirm 18+ and enter Video or Text chat in seconds without a login wall.',
  },
];

/**
 * Direct Omegle/Umingle-inspired no-signup entry card in RandomVibz Light 3D Glass aesthetic.
 */
export function ChatEntryPortal() {
  const { isAuthenticated, user, startGuestSession } = useAuth();
  const navigate = useNavigate();

  const [interests, setInterests] = useState<string[]>(['chat']);
  const [tagInput, setTagInput] = useState('');
  const [language, setLanguage] = useState(user?.language || 'en');
  const [adultConfirmed, setAdultConfirmed] = useState(Boolean(user?.isAdult));
  const [launchingMode, setLaunchingMode] = useState<'text' | 'video' | null>(null);
  const [error, setError] = useState('');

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
    try {
      if (!isAuthenticated || !user?.isAdult) {
        await startGuestSession({
          confirmAdult: true,
          acceptTerms: true,
          language: language || 'en',
        });
      }

      const params = new URLSearchParams({ autostart: '1' });
      if (language) params.set('lang', language);
      if (finalInterests.length > 0) params.set('interests', finalInterests.join(','));

      navigate(mode === 'video' ? `/chat/video?${params}` : `/chat/text?${params}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start chat right now.');
      setLaunchingMode(null);
    }
  };

  return (
    <GlassCard variant="elevated" padding="lg" className="max-w-3xl mx-auto text-center space-y-6">
      <div className="space-y-2.5">
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-ink tracking-tight">
          Live Video & Text Chat
        </h1>
        <p className="text-sm sm:text-base text-ink-secondary max-w-md mx-auto leading-relaxed">
          Meet new people worldwide through fast, moderated one-to-one chat — no sign-up page required.
        </p>
      </div>

      {/* Mode Selection Buttons: [ Text ] or [ Video ] */}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <button
          type="button"
          disabled={launchingMode !== null}
          onClick={() => handleEnterChat('text')}
          className="inline-flex items-center justify-center gap-2.5 min-w-[144px] min-h-[50px] px-7 py-3 rounded-2xl border-2 border-accent-500/85 bg-white/90 backdrop-blur-md text-accent-700 font-display font-bold text-base shadow-glass-sm hover:bg-white hover:-translate-y-0.5 transition-all disabled:opacity-60"
        >
          {launchingMode === 'text' ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <MessageSquare className="w-5 h-5" />
          )}
          <span>Text</span>
        </button>

        <span className="text-sm text-ink-secondary px-1">or</span>

        <button
          type="button"
          disabled={launchingMode !== null}
          onClick={() => handleEnterChat('video')}
          className="inline-flex items-center justify-center gap-2.5 min-w-[152px] min-h-[50px] px-7 py-3 rounded-2xl bg-gradient-to-b from-accent-500 to-accent-600 text-white font-display font-bold text-base shadow-accent-soft hover:from-accent-600 hover:to-accent-700 hover:-translate-y-0.5 transition-all disabled:opacity-60"
        >
          {launchingMode === 'video' ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Video className="w-5 h-5" />
          )}
          <span>Video</span>
        </button>
      </div>

      {/* Interest Tags Pill Input + Language Picker */}
      <div className="max-w-lg mx-auto space-y-2.5">
        <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white/90 backdrop-blur-md border border-white/90 shadow-glass-sm focus-within:border-accent-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-accent-500/15 transition-all">
          <Tag className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />

          {interests.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-accent-100 text-accent-800 text-xs font-medium"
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

          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={handleTagKeyDown}
            placeholder={interests.length === 0 ? 'Add interests (e.g. telugu, music)…' : 'Add tag + Enter'}
            aria-label="Add matching interests"
            className="flex-1 min-w-[120px] bg-transparent text-sm text-ink placeholder:text-ink-secondary/70 focus:outline-none"
          />

          <select
            aria-label="Preferred language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-xl bg-cream/95 border border-white/85 shadow-glass-sm px-2.5 py-1 text-xs font-medium text-ink focus:outline-none focus:border-accent-500"
          >
            {QUICK_LANGUAGES.map((l) => (
              <option key={l.code || 'any'} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        {/* 18+ Toggle Switch Pill */}
        <div
          className={`flex items-center justify-center gap-3 px-4 py-2.5 rounded-2xl border transition-all ${
            error && !adultConfirmed
              ? 'bg-red-50/90 border-red-300'
              : 'bg-cream/85 border-border'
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
              adultConfirmed ? 'bg-accent-600' : 'bg-cement-400'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                adultConfirmed ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
          <span className="text-xs sm:text-sm text-ink text-left">
            I confirm that I am <strong>18+</strong> and accept the{' '}
            <Link to="/terms" className="text-accent-700 font-semibold hover:underline">
              User Agreement
            </Link>.
          </span>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-red-700">
            {error}
          </p>
        )}
      </div>

      {/* 4 Mini Cream White #F8F7F3 3D Floating Feature Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 text-center">
        {FEATURE_TILES.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="rounded-2xl bg-cream/90 backdrop-blur-md border border-white/90 p-4 shadow-glass-sm space-y-2 hover:shadow-glass hover:-translate-y-0.5 hover:border-accent-300/70 transition-all"
            >
              <div className="mx-auto w-9 h-9 rounded-xl bg-white/90 border border-white shadow-glass-sm flex items-center justify-center">
                <Icon className="w-4 h-4 text-accent-500" aria-hidden="true" />
              </div>
              <h2 className="font-display text-xs sm:text-sm font-bold text-ink">{item.title}</h2>
              <p className="text-[11px] text-ink-secondary leading-relaxed">{item.description}</p>
            </div>
          );
        })}
      </div>

      {/* Optional Plus & Google Account Link Row */}
      <div className="pt-2 border-t border-border/80 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
        <Link to="/membership" className="inline-flex items-center gap-1.5 font-medium text-accent-700 hover:underline">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Explore RandomVibz Plus (Badge & Girls-Only Filter)</span>
        </Link>
        {!isAuthenticated && (
          <Link to="/login" className="hover:text-ink underline">
            Returning member? Sign in with Google →
          </Link>
        )}
      </div>
    </GlassCard>
  );
}
