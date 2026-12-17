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
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

interface UserStatsData {
  textChats: number;
  videoCalls: number;
  uniqueConnections: number;
  countriesMet: number;
  blockedUsers: number;
}

export function DashboardPage() {
  const { user } = useAuth();

  const { data: stats } = useQuery<UserStatsData>({
    queryKey: ['user', 'stats'],
    queryFn: async () => {
      const res = await fetch('/api/user/stats', { credentials: 'include' });
      const json = await res.json();
      if (!json.success) throw new Error('Failed to load stats');
      return json.data;
    },
  });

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
      description: 'Privacy toggles & blocked users',
      to: '/settings',
      icon: Settings,
    },
  ];

  return (
    <PageTransition className="space-y-8">
      {/* Header Card */}
      <GlassCard variant="elevated" padding="lg">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <GlassBadge tone={user?.isPremium ? 'accent' : 'cream'}>
                {user?.isPremium ? (
                  <span className="inline-flex items-center gap-1">
                    <Crown className="w-3.5 h-3.5" /> RandomVibz Plus Member
                  </span>
                ) : user?.username?.startsWith('guest_') ? (
                  'Verified 18+ Guest Session'
                ) : (
                  'Standard Verified Account'
                )}
              </GlassBadge>
              <span className="text-xs text-ink-secondary">@{user?.username}</span>
            </div>
            <h1 className="font-display text-3xl font-bold text-ink">
              {user?.username?.startsWith('guest_')
                ? 'Your RandomVibz Dashboard'
                : `Welcome back, ${user?.displayName || user?.username}`}
            </h1>
            <p className="text-sm text-ink-secondary">
              Launch a live one-to-one video call, jump into real-time text chat, or manage your preferences.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to="/chat/video" className="btn-primary px-5 py-3 text-sm">
              <Video className="w-4 h-4" />
              <span>Start Video Chat</span>
            </Link>
            <Link to="/chat/text" className="btn-secondary px-5 py-3 text-sm">
              <MessageSquare className="w-4 h-4 text-accent-600" />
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
                <span className="w-9 h-9 rounded-xl bg-accent-50 border border-accent-200/80 flex items-center justify-center">
                  <Icon className="w-4 h-4 text-accent-600" />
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
                  <div className="w-10 h-10 rounded-2xl bg-white dark:bg-slate-800/85 border border-border shadow-glass-sm flex items-center justify-center group-hover:border-accent-300 transition-colors">
                    <Icon className="w-5 h-5 text-accent-600 dark:text-accent-400" />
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
              {user?.isPremium ? 'Active Subscription' : 'Upgrade to RandomVibz Plus'}
            </h2>
            <p className="text-xs text-ink-secondary leading-relaxed">
              {user?.isPremium
                ? 'Manage renewal schedule, payment history, or verified Girls-Only matching filter settings.'
                : 'Unlock a verified profile badge, enhanced video quality where supported, and verified Girls-Only matching preference.'}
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
