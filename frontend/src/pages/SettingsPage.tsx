import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';

export function SettingsPage() {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<'account' | 'privacy' | 'notifications' | 'danger'>('account');

  const tabs = [
    { id: 'account', label: 'Account', icon: 'user' },
    { id: 'privacy', label: 'Privacy', icon: 'shield' },
    { id: 'notifications', label: 'Notifications', icon: 'bell' },
    { id: 'danger', label: 'Danger Zone', icon: 'alert' },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <h1 className="font-display text-3xl font-bold">Settings</h1>

      {/* Tab Navigation */}
      <div className="card p-1">
        <div className="flex gap-1" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 ${
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-primary-500/20 to-pink-500/20 text-primary-400 shadow-neon-purple'
                  : 'text-dark-100 hover:text-white hover:bg-white/5'
              }`}
              role="tab"
              aria-selected={activeTab === tab.id}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Panels */}
      {activeTab === 'account' && (
        <div className="card p-6 md:p-8 space-y-6" role="tabpanel">
          <h2 className="font-display text-xl font-bold">Account Settings</h2>
          <p className="text-dark-100">Manage your account information and preferences</p>

          <div className="space-y-6">
            <div>
              <label className="label">Email</label>
              <input
                type="email"
                value={user?.email || ''}
                className="input"
                disabled
              />
              <p className="mt-1 text-xs text-dark-200">Email cannot be changed. Contact support if needed.</p>
            </div>

            <div>
              <label htmlFor="username" className="label">Username</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-dark-100">@</span>
                <input
                  id="username"
                  type="text"
                  value={user?.username || ''}
                  className="input pl-10"
                  disabled
                />
              </div>
            </div>

            <div className="pt-4 border-t border-dark-300">
              <button
                onClick={() => logout()}
                className="btn-danger w-full sm:w-auto"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                Sign Out Everywhere
              </button>
              <p className="mt-2 text-xs text-dark-200">This will sign you out of all devices and revoke all sessions.</p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'privacy' && (
        <div className="card p-6 md:p-8 space-y-6" role="tabpanel">
          <h2 className="font-display text-xl font-bold">Privacy Settings</h2>
          <p className="text-dark-100">Control what information is visible to others</p>

          <div className="space-y-6">
            <SettingToggle
              label="Show my country"
              description="Display your country to chat partners"
              defaultChecked={true}
            />
            <SettingToggle
              label="Show my language"
              description="Display your language to chat partners"
              defaultChecked={true}
            />
            <SettingToggle
              label="Allow random matching"
              description="Be discoverable for random chat matches"
              defaultChecked={true}
            />
            <SettingToggle
              label="Allow direct messages"
              description="Allow matched users to message you after chat ends"
              defaultChecked={false}
            />
            <SettingToggle
              label="Profile visibility"
              description="Allow your profile to appear in Explore"
              defaultChecked={true}
            />
          </div>
        </div>
      )}

      {activeTab === 'notifications' && (
        <div className="card p-6 md:p-8 space-y-6" role="tabpanel">
          <h2 className="font-display text-xl font-bold">Notifications</h2>
          <p className="text-dark-100">Choose how you want to be notified</p>

          <div className="space-y-6">
            <SettingToggle
              label="New match notifications"
              description="Get notified when you're matched with someone"
              defaultChecked={true}
            />
            <SettingToggle
              label="Message notifications"
              description="Get notified of new messages in text chat"
              defaultChecked={true}
            />
            <SettingToggle
              label="Video call notifications"
              description="Get notified of incoming video calls"
              defaultChecked={true}
            />
            <SettingToggle
              label="Email notifications"
              description="Receive email updates about your account"
              defaultChecked={false}
            />
            <SettingToggle
              label="Marketing emails"
              description="Receive updates about new features and promotions"
              defaultChecked={false}
            />
          </div>
        </div>
      )}

      {activeTab === 'danger' && (
        <div className="card p-6 md:p-8 space-y-8 border border-red-500/20" role="tabpanel">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-red-500/20 flex items-center justify-center flex-shrink-0">
              <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-red-400">Danger Zone</h2>
              <p className="text-dark-100 mt-1">Irreversible and destructive actions</p>
            </div>
          </div>

          <div className="space-y-6 pt-4 border-t border-dark-300">
            <div className="flex items-center justify-between p-4 bg-red-500/10 rounded-xl">
              <div>
                <h3 className="font-semibold text-red-400">Delete Account</h3>
                <p className="text-dark-100 text-sm mt-1">Permanently delete your account and all data. This cannot be undone.</p>
              </div>
              <button className="btn-danger whitespace-nowrap">Delete Account</button>
            </div>

            <div className="flex items-center justify-between p-4 bg-orange-500/10 rounded-xl">
              <div>
                <h3 className="font-semibold text-orange-400">Export Data</h3>
                <p className="text-dark-100 text-sm mt-1">Download all your data including chats, matches, and profile info.</p>
              </div>
              <button className="btn-secondary whitespace-nowrap">Export Data</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SettingToggle({ label, description, defaultChecked }: { label: string; description: string; defaultChecked: boolean }) {
  const [checked, setChecked] = useState(defaultChecked);

  return (
    <div className="flex items-center justify-between p-4 bg-dark-300/30 rounded-xl">
      <div>
        <h3 className="font-medium">{label}</h3>
        <p className="text-dark-100 text-sm mt-0.5">{description}</p>
      </div>
      <label className="relative inline-flex items-center cursor-pointer">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          className="sr-only peer"
        />
        <div className="w-11 h-6 bg-dark-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-500/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
      </label>
    </div>
  );
}