import { useState, useEffect, FormEvent, useCallback } from 'react';
import {
  Users,
  Video,
  MessageSquare,
  Flag,
  Crown,
  Activity,
  DollarSign,
  Ban,
  Search,
  Check,
} from 'lucide-react';
import { GlassCard, GlassBadge, GlassButton, LoadingView, PageTransition } from '../components/ui';
import { apiUrl } from '../utils/api';

interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  activeTextSessions: number;
  activeVideoSessions: number;
  pendingReports: number;
  suspendedUsers: number;
  activeMemberships: number;
  totalBlocks: number;
  revenueCentsUsd: number;
  revenuePaiseInr: number;
}

interface AdminReport {
  id: string;
  reason: string;
  description: string | null;
  status: string;
  createdAt: string;
  reporter: { id: string; username: string };
  reported: { id: string; username: string; isSuspended: boolean };
}

interface AdminUser {
  id: string;
  email: string;
  username: string;
  country: string | null;
  status: string;
  role: string;
  isSuspended: boolean;
  createdAt: string;
}

interface AdminTabConfig {
  name: string;
  description: string;
  priceCentsUsd: number;
  pricePaiseInr: number;
  billingIntervalDays: number;
  girlsOnlyEnabled: boolean;
  enhancedVideoEnabled: boolean;
  premiumBadgeEnabled: boolean;
}

export function AdminPage() {
  const [tab, setTab] = useState<'overview' | 'reports' | 'users' | 'billing' | 'logs'>('overview');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [blocks, setBlocks] = useState<Array<{ id: string; blocker: { username: string }; blocked: { username: string }; createdAt: string }>>([]);
  const [logsData, setLogsData] = useState<{
    health?: { database: string; redis: string; uptimeSeconds: number; memoryRssMb: number };
    logs: Array<{ id: string; level: string; source: string; message: string; createdAt: string }>;
  }>({ logs: [] });
  const [planForm, setPlanForm] = useState<AdminTabConfig>({
    name: 'RandomVibz Plus',
    description: '',
    priceCentsUsd: 999,
    pricePaiseInr: 20000,
    billingIntervalDays: 30,
    girlsOnlyEnabled: true,
    enhancedVideoEnabled: true,
    premiumBadgeEnabled: true,
  });
  const [transactions, setTransactions] = useState<Array<{ id: string; provider: string; amountCents: number; currency: string; status: string; user: { username: string } }>>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  const loadStats = useCallback(async () => {
    const res = await fetch(apiUrl('/api/admin/stats'), { credentials: 'include' });
    const json = await res.json();
    if (json.success) setStats(json.data);
    setLoading(false);
  }, []);

  const loadReports = useCallback(async () => {
    const res = await fetch(apiUrl('/api/admin/reports'), { credentials: 'include' });
    const json = await res.json();
    if (json.success) setReports(json.data.reports);
  }, []);

  const loadUsers = useCallback(async (q = '') => {
    const res = await fetch(apiUrl(`/api/admin/users?search=${encodeURIComponent(q)}`), { credentials: 'include' });
    const json = await res.json();
    if (json.success) setUsers(json.data.users);
  }, []);

  useEffect(() => {
    let active = true;
    fetch(apiUrl('/api/admin/stats'), { credentials: 'include' })
      .then((res) => res.json())
      .then((json) => {
        if (!active) return;
        if (json.success) setStats(json.data);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (tab === 'reports') {
      fetch(apiUrl('/api/admin/reports'), { credentials: 'include' })
        .then((res) => res.json())
        .then((json) => {
          if (active && json.success) setReports(json.data.reports);
        });
    } else if (tab === 'users') {
      fetch(apiUrl(`/api/admin/users?search=${encodeURIComponent(userSearch)}`), { credentials: 'include' })
        .then((res) => res.json())
        .then((json) => {
          if (active && json.success) setUsers(json.data.users);
        });
    } else if (tab === 'billing') {
      Promise.all([
        fetch(apiUrl('/api/admin/membership-config'), { credentials: 'include' }).then((r) => r.json()),
        fetch(apiUrl('/api/admin/memberships'), { credentials: 'include' }).then((r) => r.json()),
      ]).then(([cfgJson, memJson]) => {
        if (!active) return;
        if (cfgJson.success && cfgJson.data?.config) setPlanForm(cfgJson.data.config);
        if (memJson.success) setTransactions(memJson.data.transactions || []);
      });
    } else if (tab === 'logs') {
      Promise.all([
        fetch(apiUrl('/api/admin/logs'), { credentials: 'include' }).then((r) => r.json()),
        fetch(apiUrl('/api/admin/blocks'), { credentials: 'include' }).then((r) => r.json()),
      ]).then(([logJson, blkJson]) => {
        if (!active) return;
        if (logJson.success) setLogsData(logJson.data);
        if (blkJson.success) setBlocks(blkJson.data.blocks || []);
      });
    }
    return () => {
      active = false;
    };
  }, [tab, userSearch]);

  const handleResolveReport = async (id: string, status: 'RESOLVED' | 'DISMISSED', action?: 'suspend' | 'warn') => {
    await fetch(apiUrl(`/api/admin/reports/${id}`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status, action }),
    });
    setFeedback(`Report updated (${status}).`);
    await Promise.all([loadReports(), loadStats()]);
  };

  const handleSuspendUser = async (id: string, suspended: boolean) => {
    await fetch(apiUrl(`/api/admin/users/${id}/suspend`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ suspended, reason: suspended ? 'ADMIN_REVIEW' : undefined }),
    });
    setFeedback(`User ${suspended ? 'suspended' : 'restored'}.`);
    await Promise.all([loadUsers(userSearch), loadStats()]);
  };

  const handleSavePricing = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback('');
    const res = await fetch(apiUrl('/api/admin/membership-config'), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name: planForm.name,
        description: planForm.description,
        priceCentsUsd: Number(planForm.priceCentsUsd),
        pricePaiseInr: Number(planForm.pricePaiseInr),
        billingIntervalDays: Number(planForm.billingIntervalDays),
        girlsOnlyEnabled: planForm.girlsOnlyEnabled,
        enhancedVideoEnabled: planForm.enhancedVideoEnabled,
        premiumBadgeEnabled: planForm.premiumBadgeEnabled,
      }),
    });
    if (res.ok) {
      setFeedback('Membership pricing & entitlements updated.');
    }
  };

  if (loading) return <LoadingView label="Loading admin console…" />;

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Admin Console</h1>
          <p className="text-sm text-ink-secondary">
            Real-time platform telemetry, moderation queue, membership pricing, and system health.
          </p>
        </div>
        <GlassBadge tone="accent" dot>
          Authorized Staff Only
        </GlassBadge>
      </div>

      {feedback && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <GlassCard variant="default" padding="none" className="p-1.5">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'reports', label: `Reports (${stats?.pendingReports ?? 0})` },
            { id: 'users', label: 'Users' },
            { id: 'billing', label: 'Membership & Pricing' },
            { id: 'logs', label: 'Blocks & System Health' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-medium transition-all ${
                tab === t.id
                  ? 'bg-white dark:bg-slate-800/90 text-ink shadow-glass-sm border border-border'
                  : 'text-ink-secondary hover:text-ink hover:bg-white/60 dark:hover:bg-slate-800/60'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </GlassCard>

      {tab === 'overview' && stats && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Users', value: stats.totalUsers, icon: Users },
            { label: 'Active Users', value: stats.activeUsers, icon: Activity },
            { label: 'Video Sessions', value: stats.activeVideoSessions, icon: Video },
            { label: 'Text Sessions', value: stats.activeTextSessions, icon: MessageSquare },
            { label: 'Active Memberships', value: stats.activeMemberships, icon: Crown },
            { label: 'Verified USD Revenue', value: `$${(stats.revenueCentsUsd / 100).toFixed(2)}`, icon: DollarSign },
            { label: 'Pending Reports', value: stats.pendingReports, icon: Flag },
            { label: 'Total Blocks', value: stats.totalBlocks, icon: Ban },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <GlassCard key={card.label} variant="default" padding="md" className="space-y-2">
                <div className="flex items-center justify-between text-xs text-ink-secondary">
                  <span>{card.label}</span>
                  <Icon className="w-4 h-4 text-accent-600" />
                </div>
                <p className="font-display text-2xl font-bold text-ink">{card.value}</p>
              </GlassCard>
            );
          })}
        </div>
      )}

      {tab === 'reports' && (
        <GlassCard variant="elevated" padding="lg" className="space-y-4">
          <h2 className="font-display text-xl font-semibold text-ink">User Moderation Queue</h2>
          {reports.length === 0 ? (
            <p className="text-sm text-ink-secondary py-6">No reports recorded.</p>
          ) : (
            <div className="space-y-3">
              {reports.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-800/80 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <GlassBadge tone={r.status === 'PENDING' ? 'warning' : 'neutral'}>
                        {r.status}
                      </GlassBadge>
                      <span className="font-semibold text-sm text-ink">{r.reason}</span>
                    </div>
                    <p className="text-xs text-ink-secondary">
                      Reporter: @{r.reporter.username} · Reported: @{r.reported.username}
                    </p>
                    {r.description && <p className="text-xs text-ink">{r.description}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <GlassButton size="sm" variant="secondary" onClick={() => handleResolveReport(r.id, 'DISMISSED')}>
                      Dismiss
                    </GlassButton>
                    <GlassButton size="sm" variant="danger" onClick={() => handleResolveReport(r.id, 'RESOLVED', 'suspend')}>
                      Suspend User
                    </GlassButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      )}

      {tab === 'users' && (
        <GlassCard variant="elevated" padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-ink">Registered Accounts</h2>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-ink-secondary absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search username or email…"
                className="input py-2 pl-10 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            {users.map((u) => (
              <div
                key={u.id}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-border flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-ink">
                    @{u.username}{' '}
                    <span className="text-xs font-normal text-ink-secondary">({u.email})</span>
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Role: {u.role} · Status: {u.status}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <GlassBadge tone={u.isSuspended ? 'danger' : 'success'}>
                    {u.isSuspended ? 'Suspended' : 'Active'}
                  </GlassBadge>
                  <GlassButton
                    size="sm"
                    variant={u.isSuspended ? 'secondary' : 'danger'}
                    onClick={() => handleSuspendUser(u.id, !u.isSuspended)}
                  >
                    {u.isSuspended ? 'Unsuspend' : 'Suspend'}
                  </GlassButton>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      {tab === 'billing' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <GlassCard variant="elevated" padding="lg" className="lg:col-span-5">
            <form onSubmit={handleSavePricing} className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-ink">Plan Pricing Config</h2>
              <div>
                <label className="label">Plan Name</label>
                <input
                  type="text"
                  value={planForm.name}
                  onChange={(e) => setPlanForm((p) => ({ ...p, name: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">USD Cents ($9.99 = 999)</label>
                  <input
                    type="number"
                    min={100}
                    value={planForm.priceCentsUsd}
                    onChange={(e) => setPlanForm((p) => ({ ...p, priceCentsUsd: Number(e.target.value) }))}
                    className="input"
                  />
                </div>
                <div>
                  <label className="label">INR Paise (₹200 = 20000)</label>
                  <input
                    type="number"
                    min={1000}
                    value={planForm.pricePaiseInr}
                    onChange={(e) => setPlanForm((p) => ({ ...p, pricePaiseInr: Number(e.target.value) }))}
                    className="input"
                  />
                </div>
              </div>
              <div>
                <label className="label">Billing Days</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={planForm.billingIntervalDays}
                  onChange={(e) => setPlanForm((p) => ({ ...p, billingIntervalDays: Number(e.target.value) }))}
                  className="input"
                />
              </div>
              <GlassButton type="submit" variant="primary" fullWidth>
                Save Pricing Settings
              </GlassButton>
            </form>
          </GlassCard>

          <GlassCard variant="elevated" padding="lg" className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-xl font-semibold text-ink">Recent Transactions</h2>
            {transactions.length === 0 ? (
              <p className="text-sm text-ink-secondary">No transactions recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {transactions.map((tx) => (
                  <div key={tx.id} className="p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-border flex justify-between text-xs">
                    <span>@{tx.user.username} · {tx.provider}</span>
                    <span className="font-semibold">
                      {(tx.amountCents / 100).toFixed(2)} {tx.currency} ({tx.status})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      )}

      {tab === 'logs' && (
        <div className="grid lg:grid-cols-2 gap-5">
          <GlassCard variant="elevated" padding="lg" className="space-y-4">
            <h2 className="font-display text-xl font-semibold text-ink">System Health & Logs</h2>
            {logsData.health && (
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-cream dark:bg-slate-800/80 border border-border">
                  DB: <strong>{logsData.health.database}</strong>
                </div>
                <div className="p-3 rounded-xl bg-cream dark:bg-slate-800/80 border border-border">
                  Redis: <strong>{logsData.health.redis}</strong>
                </div>
                <div className="p-3 rounded-xl bg-cream dark:bg-slate-800/80 border border-border">
                  Uptime: <strong>{logsData.health.uptimeSeconds}s</strong>
                </div>
                <div className="p-3 rounded-xl bg-cream dark:bg-slate-800/80 border border-border">
                  RSS: <strong>{logsData.health.memoryRssMb} MB</strong>
                </div>
              </div>
            )}
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {logsData.logs.map((l) => (
                <div key={l.id} className="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-border text-xs">
                  <span className="font-semibold text-accent-700 dark:text-accent-300">[{l.level}]</span> {l.source}: {l.message}
                </div>
              ))}
            </div>
          </GlassCard>

          <GlassCard variant="elevated" padding="lg" className="space-y-4">
            <h2 className="font-display text-xl font-semibold text-ink">Blocked Pairs ({blocks.length})</h2>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {blocks.map((b) => (
                <div key={b.id} className="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-border text-xs">
                  @{b.blocker.username} blocked @{b.blocked.username}
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      )}
    </PageTransition>
  );
}
