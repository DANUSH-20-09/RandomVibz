import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Video,
  MessageSquare,
  Globe,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import {
  GlassCard,
  GlassBadge,
  GlassButton,
  LazyAmbientGlassScene,
  PageTransition,
} from '../components/ui';

const LANGUAGES = [
  { code: '', label: 'Any Language (Global)' },
  { code: 'en', label: 'English' },
  { code: 'te', label: 'Telugu' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ta', label: 'Tamil' },
  { code: 'kn', label: 'Kannada' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'ja', label: 'Japanese' },
];

const COUNTRIES = [
  { code: '', label: 'Global (Country-Independent)' },
  { code: 'IN', label: 'India' },
  { code: 'US', label: 'United States' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'CA', label: 'Canada' },
  { code: 'AU', label: 'Australia' },
  { code: 'DE', label: 'Germany' },
  { code: 'FR', label: 'France' },
  { code: 'JP', label: 'Japan' },
];

export function MatchPage() {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();

  const [selectedMode, setSelectedMode] = useState<'video' | 'text'>('video');
  const [language, setLanguage] = useState(user?.language || 'en');
  const [country, setCountry] = useState('');
  const [girlsOnly, setGirlsOnly] = useState(false);

  const { data: membershipData } = useQuery({
    queryKey: ['membership', 'status'],
    queryFn: async () => {
      const res = await fetch('/api/membership/status', { credentials: 'include' });
      const json = await res.json();
      return json?.data ?? null;
    },
    enabled: isAuthenticated,
  });

  const canUseGirlsOnly = Boolean(membershipData?.entitlements?.girlsOnlyMatching);

  const handleStart = () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    const params = new URLSearchParams({ autostart: '1' });
    if (language) params.set('lang', language);
    if (country) params.set('country', country);
    if (girlsOnly && canUseGirlsOnly) params.set('girlsOnly', '1');

    navigate(selectedMode === 'video' ? `/chat/video?${params}` : `/chat/text?${params}`);
  };

  return (
    <PageTransition className="max-w-5xl mx-auto">
      <div className="relative overflow-hidden rounded-4xl glass-strong p-6 sm:p-10 space-y-8">
        <LazyAmbientGlassScene variant="matching" />

        <div className="relative z-10 text-center max-w-2xl mx-auto space-y-3">
          <GlassBadge tone="cream" dot pulseDot className="mx-auto">
            Separated Video & Text Queues
          </GlassBadge>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink">
            Select Communication Mode
          </h1>
          <p className="text-sm sm:text-base text-ink-secondary">
            Choose Video Chat or Text Chat. Video callers match strictly with Video users, and Text users match strictly with Text users.
          </p>
        </div>

        {/* Two Primary Modes */}
        <div className="relative z-10 grid md:grid-cols-2 gap-5">
          <button
            type="button"
            onClick={() => setSelectedMode('video')}
            aria-pressed={selectedMode === 'video'}
            className="text-left"
          >
            <GlassCard
              variant={selectedMode === 'video' ? 'elevated' : 'default'}
              interactive
              padding="lg"
              className={`h-full transition-all ${
                selectedMode === 'video'
                  ? 'ring-2 ring-accent-500 border-accent-300'
                  : 'opacity-85 hover:opacity-100'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="w-12 h-12 rounded-2xl bg-accent-50 border border-accent-200 flex items-center justify-center">
                  <Video className="w-6 h-6 text-accent-600" />
                </div>
                <GlassBadge tone={selectedMode === 'video' ? 'accent' : 'neutral'}>
                  {selectedMode === 'video' ? 'Selected' : 'Video Queue'}
                </GlassBadge>
              </div>
              <h2 className="mt-5 font-display text-2xl font-bold text-ink">Video Chat</h2>
              <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
                Live one-to-one WebRTC video & voice calling with camera preview, mute, camera toggle, Next skip, and instant Block/Report.
              </p>
            </GlassCard>
          </button>

          <button
            type="button"
            onClick={() => setSelectedMode('text')}
            aria-pressed={selectedMode === 'text'}
            className="text-left"
          >
            <GlassCard
              variant={selectedMode === 'text' ? 'elevated' : 'default'}
              interactive
              padding="lg"
              className={`h-full transition-all ${
                selectedMode === 'text'
                  ? 'ring-2 ring-accent-500 border-accent-300'
                  : 'opacity-85 hover:opacity-100'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="w-12 h-12 rounded-2xl bg-cream border border-border flex items-center justify-center">
                  <MessageSquare className="w-6 h-6 text-accent-600" />
                </div>
                <GlassBadge tone={selectedMode === 'text' ? 'accent' : 'neutral'}>
                  {selectedMode === 'text' ? 'Selected' : 'Text Queue'}
                </GlassBadge>
              </div>
              <h2 className="mt-5 font-display text-2xl font-bold text-ink">Text Chat</h2>
              <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
                Real-time isolated text messaging with instant delivery timestamps, Next switching, and zero file attachments.
              </p>
            </GlassCard>
          </button>
        </div>

        {/* Matching Preferences */}
        <GlassCard variant="cream" padding="lg" className="relative z-10 space-y-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Globe className="w-4 h-4 text-accent-600" />
            <span>Global Matching Filters</span>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="match-lang" className="label">Preferred Language</label>
              <select
                id="match-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="input"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code || 'any'} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="match-country" className="label">Country Affinity (Optional)</label>
              <select
                id="match-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="input"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code || 'global'} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-white/85 border border-border">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-accent-600" />
                <span className="text-sm font-semibold text-ink">Girls-Only Matching Filter</span>
                {!canUseGirlsOnly && (
                  <GlassBadge tone="neutral">
                    <Lock className="w-3 h-3" /> Plus Entitlement
                  </GlassBadge>
                )}
              </div>
              <p className="text-xs text-ink-secondary">
                {canUseGirlsOnly
                  ? 'Available with your verified Plus membership and gender consent.'
                  : 'Requires RandomVibz Plus membership + verified Female profile consent in Profile Settings.'}
              </p>
            </div>

            {canUseGirlsOnly ? (
              <input
                type="checkbox"
                checked={girlsOnly}
                onChange={(e) => setGirlsOnly(e.target.checked)}
                aria-label="Enable Girls-Only Matching Filter"
                className="h-5 w-5 accent-accent-600 shrink-0"
              />
            ) : (
              <Link to="/membership" className="btn-secondary px-4 py-2 text-xs shrink-0">
                View Plan
              </Link>
            )}
          </div>
        </GlassCard>

        {/* Action CTA */}
        <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-ink-secondary inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-accent-600" />
            18+ verified · Real user matchmaking only (never simulated).
          </p>

          <GlassButton
            variant="primary"
            size="lg"
            onClick={handleStart}
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            {isAuthenticated
              ? `Find ${selectedMode === 'video' ? 'Video' : 'Text'} Partner`
              : 'Sign in with Google to Start'}
          </GlassButton>
        </div>
      </div>
    </PageTransition>
  );
}
