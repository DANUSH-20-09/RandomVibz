import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  User,
  Shield,
  Ban,
  AlertTriangle,
  Download,
  LogOut,
  Check,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { GlassCard, GlassButton, PageTransition } from '../components/ui';
import { apiFetch } from '../utils/api';

type TabId = 'account' | 'privacy' | 'blocked' | 'danger';

interface BlockedUserItem {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
}

export function SettingsPage() {
  const { user, updateProfile, logoutAll, deleteAccount } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<TabId>('account');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const { data: blockedUsers = [], isLoading: blockedLoading } = useQuery<BlockedUserItem[]>({
    queryKey: ['safety', 'blocked'],
    queryFn: async () => {
      const res = await apiFetch('/api/safety/blocked');
      const json = await res.json();
      return json?.data?.blocked ?? [];
    },
    enabled: activeTab === 'blocked',
  });

  const handleTogglePrivacy = async (
    field: 'showCountry' | 'showLanguage' | 'allowRandomMatch',
    nextVal: boolean
  ) => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      await updateProfile({ [field]: nextVal });
      setStatusMessage('Privacy preference updated.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save setting.');
    }
  };

  const handleUnblock = async (targetId: string) => {
    try {
      await apiFetch(`/api/safety/block/${targetId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      await queryClient.invalidateQueries({ queryKey: ['safety', 'blocked'] });
      setStatusMessage('User unblocked.');
    } catch {
      setErrorMessage('Failed to unblock user.');
    }
  };

  const handleExport = async () => {
    try {
      const res = await apiFetch('/api/user/export');
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'randomvibz-export.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setErrorMessage('Failed to export account data.');
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setIsDeleting(true);
    try {
      await deleteAccount();
      navigate('/');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to delete account.');
      setIsDeleting(false);
    }
  };

  const tabs: Array<{ id: TabId; label: string; icon: typeof User }> = [
    { id: 'account', label: 'Account', icon: User },
    { id: 'privacy', label: 'Privacy', icon: Shield },
    { id: 'blocked', label: 'Blocked Users', icon: Ban },
    { id: 'danger', label: 'Danger Zone', icon: AlertTriangle },
  ];

  return (
    <PageTransition className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">Settings</h1>
        <p className="text-sm text-ink-secondary">
          Control privacy visibility, manage blocked matches, export data, or manage your session.
        </p>
      </div>

      {statusMessage && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Tab Navigation */}
      <GlassCard variant="default" padding="none" className="p-1.5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="tablist">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-2xl text-xs sm:text-sm font-medium transition-all ${
                  active
                    ? 'bg-white dark:bg-slate-800/90 text-ink shadow-glass-sm border border-border'
                    : 'text-ink-secondary hover:text-ink hover:bg-white/60 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </GlassCard>

      {activeTab === 'account' && (
        <GlassCard variant="elevated" padding="lg" className="space-y-5" role="tabpanel">
          <h2 className="font-display text-xl font-semibold text-ink">Google Account</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Verified Email</label>
              <input type="email" value={user?.email || ''} disabled className="input opacity-75" />
            </div>
            <div>
              <label className="label">Handle</label>
              <input type="text" value={`@${user?.username || ''}`} disabled className="input opacity-75" />
            </div>
          </div>

          <div className="pt-4 border-t border-border flex flex-wrap gap-3">
            <GlassButton
              variant="secondary"
              leftIcon={<Download className="w-4 h-4" />}
              onClick={handleExport}
            >
              Export My Data (JSON)
            </GlassButton>
            <GlassButton
              variant="danger"
              leftIcon={<LogOut className="w-4 h-4" />}
              onClick={async () => {
                await logoutAll();
                navigate('/');
              }}
            >
              Sign Out All Devices
            </GlassButton>
          </div>
        </GlassCard>
      )}

      {activeTab === 'privacy' && (
        <GlassCard variant="elevated" padding="lg" className="space-y-4" role="tabpanel">
          <h2 className="font-display text-xl font-semibold text-ink">Privacy Controls</h2>
          {[
            {
              key: 'showCountry' as const,
              label: 'Show my country to matches',
              desc: 'When off, your country badge stays hidden during video and text chat.',
              value: user?.showCountry ?? true,
            },
            {
              key: 'showLanguage' as const,
              label: 'Show my preferred language',
              desc: 'Displays your spoken language tag on partner cards.',
              value: user?.showLanguage ?? true,
            },
            {
              key: 'allowRandomMatch' as const,
              label: 'Allow random matching',
              desc: 'Controls whether your account can enter live Video and Text queues.',
              value: user?.allowRandomMatch ?? true,
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-surface-secondary dark:bg-slate-800/80 border border-border cursor-pointer"
            >
              <div>
                <p className="text-sm font-semibold text-ink">{item.label}</p>
                <p className="text-xs text-ink-secondary mt-0.5">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={item.value}
                onChange={(e) => handleTogglePrivacy(item.key, e.target.checked)}
                className="h-5 w-5 rounded accent-accent-600 shrink-0"
              />
            </label>
          ))}
        </GlassCard>
      )}

      {activeTab === 'blocked' && (
        <GlassCard variant="elevated" padding="lg" className="space-y-4" role="tabpanel">
          <h2 className="font-display text-xl font-semibold text-ink">Blocked Users</h2>
          <p className="text-xs text-ink-secondary">
            Blocked accounts cannot be matched with you in either Video or Text chat.
          </p>

          {blockedLoading ? (
            <p className="text-sm text-ink-secondary py-6">Loading blocked users…</p>
          ) : blockedUsers.length === 0 ? (
            <div className="rounded-2xl bg-cream dark:bg-slate-800/80 border border-border p-6 text-center text-sm text-ink-secondary">
              You have not blocked any users.
            </div>
          ) : (
            <div className="space-y-2.5">
              {blockedUsers.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-border"
                >
                  <div>
                    <p className="text-sm font-semibold text-ink">{b.displayName || b.username}</p>
                    <p className="text-xs text-ink-secondary">@{b.username}</p>
                  </div>
                  <GlassButton variant="secondary" size="sm" onClick={() => handleUnblock(b.id)}>
                    Unblock
                  </GlassButton>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      )}

      {activeTab === 'danger' && (
        <GlassCard variant="elevated" padding="lg" className="space-y-5 border-red-200" role="tabpanel">
          <h2 className="font-display text-xl font-semibold text-red-700">Delete Account</h2>
          <p className="text-sm text-ink-secondary leading-relaxed">
            Permanently deactivates your RandomVibz account, revokes active sessions, and anonymizes profile details. Type <code className="font-mono font-semibold text-ink">DELETE</code> below to confirm.
          </p>
          <input
            type="text"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="Type DELETE to confirm"
            className="input max-w-xs"
          />
          <div>
            <GlassButton
              variant="danger"
              isLoading={isDeleting}
              disabled={deleteConfirmText !== 'DELETE'}
              onClick={handleDeleteAccount}
            >
              Permanently Delete Account
            </GlassButton>
          </div>
        </GlassCard>
      )}
    </PageTransition>
  );
}
