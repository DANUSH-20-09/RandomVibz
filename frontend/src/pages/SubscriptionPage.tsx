import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Crown, Calendar, CheckCircle2, RefreshCw, XCircle, LogOut } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { GlassCard, GlassBadge, GlassButton, LoadingView, PageTransition } from '../components/ui';
import { apiFetch } from '../utils/api';

export function SubscriptionPage() {
  const navigate = useNavigate();
  const { switchToAnonymousGuest } = useAuth();
  const queryClient = useQueryClient();
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['membership', 'status'],
    queryFn: async () => {
      const res = await apiFetch('/api/membership/status');
      const json = await res.json();
      if (!json.success) throw new Error('Unable to load subscription');
      return json.data;
    },
  });

  const handleAction = async (endpoint: '/api/membership/cancel' | '/api/membership/renew') => {
    setError('');
    setFeedback('');
    setActionLoading(true);
    try {
      const res = await apiFetch(endpoint, { method: 'POST' });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Unable to update subscription.');
      }
      await queryClient.invalidateQueries({ queryKey: ['membership', 'status'] });
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      setFeedback(
        endpoint.endsWith('cancel')
          ? 'Auto-renewal cancelled. Benefits remain active through your period end.'
          : 'Auto-renewal resumed.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update subscription.');
    } finally {
      setActionLoading(false);
    }
  };

  if (isLoading) return <LoadingView label="Loading subscription status…" />;

  const membership = data?.membership;
  const isActive = Boolean(data?.isActive);
  const entitlements = data?.entitlements ?? {};

  return (
    <PageTransition className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Subscription</h1>
          <p className="text-sm text-ink-secondary">
            View membership expiration dates, active entitlements, and renewal state.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              await switchToAnonymousGuest();
              navigate('/');
            }}
            className="btn-secondary px-4 py-2.5 text-sm inline-flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" />
            <span>Log out / Switch to Anonymous Guest</span>
          </button>
          <Link to="/payment" className="btn-secondary px-4 py-2.5 text-sm">
            Payment History
          </Link>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <GlassCard variant="elevated" padding="lg" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-cream dark:bg-slate-800/80 border border-border flex items-center justify-center">
              <Crown className="w-5 h-5 text-accent-600 dark:text-accent-400" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-ink">
                {data?.plan?.name || 'RandomVibz Plus'}
              </h2>
              <p className="text-xs text-ink-secondary">
                {membership ? `Gateway: ${membership.provider}` : 'No paid subscription yet'}
              </p>
            </div>
          </div>

          <GlassBadge tone={isActive ? 'success' : 'neutral'} dot>
            {membership ? membership.status : 'FREE TIER'}
          </GlassBadge>
        </div>

        {membership ? (
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-2xl bg-surface-secondary dark:bg-slate-800/80 border border-border p-4">
              <p className="text-ink-secondary flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-accent-600 dark:text-accent-400" /> Current Period End
              </p>
              <p className="font-semibold text-ink text-sm mt-1">
                {new Date(membership.currentPeriodEnd).toLocaleDateString()}
              </p>
            </div>
            <div className="rounded-2xl bg-surface-secondary dark:bg-slate-800/80 border border-border p-4">
              <p className="text-ink-secondary">Auto-Renewal</p>
              <p className="font-semibold text-ink text-sm mt-1">
                {membership.cancelAtPeriodEnd ? 'Cancelled at period end' : 'Scheduled'}
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-cream dark:bg-slate-800/80 border border-border p-5 space-y-3">
            <p className="text-sm text-ink">
              You are currently on the standard free RandomVibz experience.
            </p>
            <Link to="/membership" className="btn-primary px-5 py-2.5 text-sm">
              Explore Membership Plan
            </Link>
          </div>
        )}

        <div className="pt-4 border-t border-border space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            Active Entitlements
          </p>
          <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
            {[
              { label: 'Premium Badge', on: entitlements.premiumBadge },
              { label: 'Premium Appearance', on: entitlements.premiumAppearance },
              { label: 'Enhanced Video Quality', on: entitlements.enhancedVideoQuality },
              { label: 'Verified Girls-Only Filter', on: entitlements.girlsOnlyMatching },
            ].map((e) => (
              <div
                key={e.label}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-border"
              >
                <span className="text-ink font-medium">{e.label}</span>
                <GlassBadge tone={e.on ? 'success' : 'neutral'}>
                  {e.on ? 'Active' : 'Inactive'}
                </GlassBadge>
              </div>
            ))}
          </div>
        </div>

        {isActive && membership && (
          <div className="pt-2 flex flex-wrap gap-3">
            {membership.cancelAtPeriodEnd ? (
              <GlassButton
                variant="primary"
                isLoading={actionLoading}
                leftIcon={<RefreshCw className="w-4 h-4" />}
                onClick={() => handleAction('/api/membership/renew')}
              >
                Resume Renewal
              </GlassButton>
            ) : (
              <GlassButton
                variant="danger"
                isLoading={actionLoading}
                leftIcon={<XCircle className="w-4 h-4" />}
                onClick={() => handleAction('/api/membership/cancel')}
              >
                Cancel Renewal
              </GlassButton>
            )}
          </div>
        )}
      </GlassCard>
    </PageTransition>
  );
}
