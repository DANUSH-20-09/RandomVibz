import { useState, FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Video,
  MessageSquare,
  Globe,
  Users,
  Sparkles,
  Settings,
  Compass,
  Crown,
  Pencil,
  Check,
  X,
  Mail,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useGeoLocation } from '../hooks/useGeoLocation';
import {
  DISPLAY_NAME_STORAGE_KEY,
  validateDisplayNameInput,
  getSavedDisplayName,
} from '../utils/displayName';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';
import { apiFetch } from '../utils/api';

interface UserStatsData {
  textChats: number;
  videoCalls: number;
  uniqueConnections: number;
  countriesMet: number;
  blockedUsers: number;
}

export function DashboardPage() {
  const { user, isAuthenticated, isMembershipSession, updateProfile, switchToAnonymousGuest } = useAuth();
  const { geo, isDevMode, devCountryOverride, setDevCountryOverride } = useGeoLocation();

  const [savedLocalName, setSavedLocalName] = useState<string | undefined>(() => getSavedDisplayName());
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [nameError, setNameError] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [nameSavedFlash, setNameSavedFlash] = useState(false);

  const canFetchStats = Boolean(isAuthenticated && user?.isAdult);
  const { data: stats } = useQuery<UserStatsData>({
    queryKey: ['user', 'stats'],
    queryFn: async () => {
      const res = await apiFetch('/api/user/stats');
      const json = await res.json();
      if (!json.success) throw new Error('Failed to load stats');
      return json.data;
    },
    enabled: canFetchStats,
  });

  const isGuestOrAnon = !user || user.username.startsWith('guest_');
  const resolvedDisplayName =
    (user?.displayName && user.displayName !== 'Stranger' ? user.displayName : undefined) ||
    savedLocalName ||
    user?.displayName ||
    user?.username ||
    'Guest';

  const handleStartEdit = () => {
    setNameDraft(resolvedDisplayName === 'Stranger' || resolvedDisplayName === 'Guest' ? '' : resolvedDisplayName);
    setNameError('');
    setEditingName(true);
  };

  const handleCancelEdit = () => {
    setEditingName(false);
    setNameError('');
  };

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault();
    const valid = validateDisplayNameInput(nameDraft);
    if (!valid) {
      setNameError('Use 2–24 characters (letters, numbers, spaces, or underscores).');
      return;
    }

    setNameError('');
    setSavingName(true);
    try {
      if (typeof window !== 'undefined') {
        try {
          window.localStorage?.setItem(DISPLAY_NAME_STORAGE_KEY, valid);
        } catch {
          // Ignore storage write restriction
        }
      }
      setSavedLocalName(valid);
      if (isAuthenticated && user) {
        await updateProfile({ displayName: valid });
      }
      setEditingName(false);
      setNameSavedFlash(true);
      window.setTimeout(() => setNameSavedFlash(false), 2500);
    } catch (err) {
      setNameError(err instanceof Error ? err.message : 'Unable to save display name.');
    } finally {
      setSavingName(false);
    }
  };

  const statCards = [
    { label: 'Video Calls', value: stats?.videoCalls ?? 0, icon: Video },
    { label: 'Text Chats', value: stats?.textChats ?? 0, icon: MessageSquare },
    { label: 'Unique Matches', value: stats?.uniqueConnections ?? 0, icon: Users },
    { label: 'Countries Met', value: stats?.countriesMet ?? 0, icon: Globe },
  ];

  const actions = [
    {
      label: 'Select Chat Mode',
      description: 'Pick Video or Text matching queues',
      to: '/match',
      icon: Compass,
    },
    {
      label: 'Video Chat',
      description: 'One-to-one WebRTC camera call',
      to: '/chat/video',
      icon: Video,
    },
    {
      label: 'Text Chat',
      description: 'Isolated real-time messaging',
      to: '/chat/text',
      icon: MessageSquare,
    },
    {
      label: 'Account Settings',
      description: isMembershipSession ? 'Privacy toggles & blocked users' : 'Open Membership Mail ID to manage Plus settings',
      to: isMembershipSession ? '/settings' : '/membership?auth=1',
      icon: Settings,
    },
  ];

  return (
    <PageTransition className="space-y-8">
      {/* Header Card */}
      <GlassCard variant="elevated" padding="lg">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <GlassBadge tone={user?.isPremium ? 'accent' : 'cream'}>
                {user?.isPremium ? (
                  <span className="inline-flex items-center gap-1">
                    <Crown className="w-3.5 h-3.5" /> RandomVibz Plus Member
                  </span>
                ) : user?.username?.startsWith('guest_') ? (
                  'Verified 18+ Guest Session'
                ) : user ? (
                  'Verified Mail Account'
                ) : (
                  'Guest Preview'
                )}
              </GlassBadge>

              <span className="text-xs font-medium text-ink-secondary">
                {user ? `@${user.username}` : '@guest'}
              </span>

              {!isGuestOrAnon && user?.email && (
                <span className="inline-flex items-center gap-1 text-xs text-ink-secondary">
                  <Mail className="w-3.5 h-3.5 text-accent-500 dark:text-indigo-300" />
                  <span>{user.email}</span>
                </span>
              )}

              <span
                data-testid="dashboard-country-badge"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cream/90 dark:bg-white/10 border border-white/85 dark:border-white/15 text-xs font-semibold text-ink shadow-glass-sm"
              >
                <span aria-hidden="true">{geo.flag}</span>
                <span>
                  {geo.countryName} &bull; {geo.currency}
                </span>
              </span>
            </div>

            {editingName ? (
              <form onSubmit={handleSaveName} className="space-y-2 pt-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => {
                      setNameDraft(e.target.value);
                      if (nameError) setNameError('');
                    }}
                    maxLength={24}
                    autoFocus
                    aria-label="Edit display name"
                    placeholder="Display name (2–24 chars)"
                    className="input max-w-[260px] py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={savingName}
                    className="btn-primary px-4 py-2 text-xs sm:text-sm min-h-[38px] gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{savingName ? 'Saving…' : 'Save'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="btn-secondary px-3.5 py-2 text-xs sm:text-sm min-h-[38px] gap-1.5"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                </div>
                {nameError && (
                  <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {nameError}
                  </p>
                )}
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink">
                  {isGuestOrAnon ? `Hi, ${resolvedDisplayName}` : `Welcome back, ${resolvedDisplayName}`}
                </h1>
                <button
                  type="button"
                  onClick={handleStartEdit}
                  aria-label="Edit Name"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cream/90 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-white/85 dark:border-white/15 text-xs font-semibold text-ink shadow-glass-sm transition-all"
                >
                  <Pencil className="w-3.5 h-3.5 text-accent-600 dark:text-indigo-300" aria-hidden="true" />
                  <span>Edit Name</span>
                </button>
                {nameSavedFlash && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <Check className="w-3.5 h-3.5" /> Saved
                  </span>
                )}
              </div>
            )}

            <p className="text-sm text-ink-secondary">
              {isGuestOrAnon
                ? 'Your anonymous 18+ session is verified by Cloudflare Turnstile — no email required for Video or Text chat.'
                : 'Launch a live one-to-one video call, jump into real-time text chat, or customize how strangers see your name.'}
            </p>

            {isGuestOrAnon && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <Link
                  to="/membership?auth=1"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent-50 dark:bg-accent-500/20 border border-accent-200 dark:border-accent-400/30 text-xs font-semibold text-accent-700 dark:text-accent-200 hover:bg-accent-100 dark:hover:bg-accent-500/30 transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Manage Membership / Restore Plus Pass</span>
                </Link>
              </div>
            )}

            {isAuthenticated && !isGuestOrAnon && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void switchToAnonymousGuest()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Log out / Switch to Anonymous Guest</span>
                </button>
              </div>
            )}

            {isDevMode && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-ink-secondary">
                <span className="px-2 py-0.5 rounded bg-accent-500/15 text-accent-700 dark:text-indigo-300 font-semibold">
                  DEV GEO
                </span>
                {[
                  { code: null, label: 'Auto' },
                  { code: 'IN', label: '🇮🇳 IN (₹200)' },
                  { code: 'US', label: '🇺🇸 US ($9.99)' },
                  { code: 'GB', label: '🇬🇧 GB ($9.99)' },
                ].map((opt) => {
                  const active = (opt.code === null && !devCountryOverride) || devCountryOverride === opt.code;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setDevCountryOverride(opt.code)}
                      className={`px-2 py-0.5 rounded-lg border transition-colors ${
                        active
                          ? 'bg-accent-500 text-white border-accent-500'
                          : 'bg-cream/80 dark:bg-slate-800/80 border-white/80 dark:border-white/15 hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <Link to="/chat/video" className="btn-primary px-5 py-3 text-sm">
              <Video className="w-4 h-4" />
              <span>Start Video Chat</span>
            </Link>
            <Link to="/chat/text" className="btn-secondary px-5 py-3 text-sm">
              <MessageSquare className="w-4 h-4 text-accent-600 dark:text-indigo-300" />
              <span>Start Text Chat</span>
            </Link>
          </div>
        </div>
      </GlassCard>

      {/* Real Aggregated Statistics */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((item) => {
          const Icon = item.icon;
          return (
            <GlassCard key={item.label} variant="default" interactive padding="md" className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-ink-secondary">{item.label}</span>
                <span className="w-9 h-9 rounded-xl bg-accent-50 dark:bg-white/10 border border-accent-200/80 dark:border-white/15 flex items-center justify-center shadow-glass-sm">
                  <Icon className="w-4 h-4 text-accent-600 dark:text-indigo-300" aria-hidden="true" />
                </span>
              </div>
              <p className="font-display text-3xl font-bold text-ink">{item.value}</p>
            </GlassCard>
          );
        })}
      </div>

      {/* Quick Launch & Membership */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 grid sm:grid-cols-2 gap-4">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <Link key={action.to} to={action.to} className="block group">
                <GlassCard variant="cream" interactive padding="md" className="h-full space-y-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-white dark:bg-white/10 border border-border dark:border-white/15 shadow-glass-sm flex items-center justify-center group-hover:border-accent-300 transition-colors">
                    <Icon className="w-5 h-5 text-accent-600 dark:text-indigo-300" aria-hidden="true" />
                  </div>
                  <h2 className="font-display text-lg font-semibold text-ink">{action.label}</h2>
                  <p className="text-xs text-ink-secondary">{action.description}</p>
                </GlassCard>
              </Link>
            );
          })}
        </div>

        <GlassCard variant="elevated" padding="lg" className="lg:col-span-4 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <GlassBadge tone="accent">
              <Sparkles className="w-3.5 h-3.5" />
              Membership
            </GlassBadge>
            <h2 className="font-display text-xl font-bold text-ink">
              {user?.isPlus || user?.isPremium
                ? `Active Plus (${user?.plusTier || '1M'})`
                : 'Upgrade to RandomVibz Plus'}
            </h2>
            <p className="text-xs text-ink-secondary leading-relaxed">
              {user?.isPlus || user?.isPremium
                ? user?.plusExpiresAt
                  ? `Active through ${new Date(user.plusExpiresAt).toLocaleString()}. Manage renewal, payment receipts, or Girls-Only filter settings.`
                  : 'Manage pass expiry, payment history, or verified Girls-Only matching filter settings.'
                : 'Choose flexible 1-hour, 24-hour, 1-week, 1-month, or 1-year passes with UPI (PhonePe/GPay), Cards, or Stripe. Secured with Mail ID OTP.'}
            </p>
          </div>
          <Link
            to={user?.isPremium ? '/subscription' : '/membership'}
            className="btn-secondary w-full py-2.5 text-sm"
          >
            {user?.isPremium ? 'Manage Subscription' : 'Explore Membership'}
          </Link>
        </GlassCard>
      </div>
    </PageTransition>
  );
}
