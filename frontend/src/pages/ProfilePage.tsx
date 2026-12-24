import { useState, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Crown, CheckCircle2, Globe, Languages, Edit3, X, LogOut } from 'lucide-react';
import { GenderOption } from '@randomvibz/shared';
import { useAuth } from '../hooks/useAuth';
import { GlassCard, GlassBadge, GlassButton, PageTransition } from '../components/ui';

export function ProfilePage() {
  const navigate = useNavigate();
  const { user, updateProfile, switchToAnonymousGuest } = useAuth();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const [username, setUsername] = useState(user?.username || '');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [country, setCountry] = useState(user?.country || '');
  const [language, setLanguage] = useState(user?.language || 'en');
  const [gender, setGender] = useState<GenderOption>(user?.gender || GenderOption.UNSPECIFIED);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    setSaving(true);

    try {
      await updateProfile({
        username: username.trim(),
        displayName: displayName.trim() || null,
        bio: bio.trim() || null,
        country: country || null,
        language,
        gender,
      });
      setEditing(false);
      setFeedback('Profile updated cleanly.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageTransition className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Your Profile</h1>
          <p className="text-sm text-ink-secondary">
            Manage what chat partners see. Your private email and exact date of birth remain hidden.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <GlassButton
            variant="secondary"
            leftIcon={<LogOut className="w-4 h-4" />}
            onClick={async () => {
              await switchToAnonymousGuest();
              navigate('/');
            }}
          >
            Log out / Switch to Anonymous Guest
          </GlassButton>
          {!editing && (
            <GlassButton
              variant="secondary"
              leftIcon={<Edit3 className="w-4 h-4" />}
              onClick={() => {
                setUsername(user?.username || '');
                setDisplayName(user?.displayName || '');
                setBio(user?.bio || '');
                setCountry(user?.country || '');
                setLanguage(user?.language || 'en');
                setGender(user?.gender || GenderOption.UNSPECIFIED);
                setEditing(true);
              }}
            >
              Edit Profile
            </GlassButton>
          )}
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

      {/* Profile Header Card — verified Google photo only (no file upload inputs) */}
      <GlassCard
        variant={user?.isPremium ? 'cream' : 'elevated'}
        padding="lg"
        className="space-y-6"
      >
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.displayName || user.username}
              className="w-20 h-20 rounded-3xl object-cover border-2 border-white shadow-glass-sm shrink-0"
            />
          ) : (
            <div className="w-20 h-20 rounded-3xl bg-accent-100 border border-accent-200 flex items-center justify-center font-display text-2xl font-bold text-accent-700 shrink-0">
              {(user?.displayName || user?.username || 'U')[0].toUpperCase()}
            </div>
          )}

          <div className="flex-1 text-center sm:text-left space-y-2">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <h2 className="font-display text-2xl font-bold text-ink">
                {user?.displayName || user?.username}
              </h2>
              {user?.isPremium && (
                <GlassBadge tone="accent">
                  <Crown className="w-3.5 h-3.5" />
                  Plus Member
                </GlassBadge>
              )}
              {user?.isAdult && <GlassBadge tone="success">18+ Verified</GlassBadge>}
            </div>
            <p className="text-sm text-ink-secondary">@{user?.username}</p>
            {user?.bio && <p className="text-sm text-ink leading-relaxed pt-1">{user.bio}</p>}
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 pt-4 border-t border-border text-xs">
          <div className="rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-border p-3.5">
            <p className="text-ink-secondary flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-accent-600 dark:text-accent-400" /> Country
            </p>
            <p className="font-semibold text-ink mt-1">{user?.country || 'Global'}</p>
          </div>
          <div className="rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-border p-3.5">
            <p className="text-ink-secondary flex items-center gap-1.5">
              <Languages className="w-3.5 h-3.5 text-accent-600 dark:text-accent-400" /> Language
            </p>
            <p className="font-semibold text-ink mt-1 uppercase">{user?.language || 'en'}</p>
          </div>
          <div className="rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-border p-3.5">
            <p className="text-ink-secondary">Member Since</p>
            <p className="font-semibold text-ink mt-1">
              {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Active'}
            </p>
          </div>
        </div>
      </GlassCard>

      {/* Edit Form */}
      {editing && (
        <GlassCard variant="elevated" padding="lg">
          <form onSubmit={handleSave} className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold text-ink">Update Details</h3>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="p-2 rounded-xl hover:bg-cement-50 text-ink-secondary"
                aria-label="Close edit form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-username" className="label">Username</label>
                <input
                  id="prof-username"
                  type="text"
                  required
                  minLength={3}
                  maxLength={30}
                  pattern="[a-zA-Z0-9_]+"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="prof-display" className="label">Display Name</label>
                <input
                  id="prof-display"
                  type="text"
                  minLength={2}
                  maxLength={50}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="input"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prof-bio" className="label">Short Bio (Optional)</label>
              <textarea
                id="prof-bio"
                rows={3}
                maxLength={280}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share topics you enjoy chatting about…"
                className="input resize-none"
              />
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="prof-country" className="label">Country</label>
                <select
                  id="prof-country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="input"
                >
                  <option value="">Global / Unspecified</option>
                  <option value="US">United States</option>
                  <option value="IN">India</option>
                  <option value="GB">United Kingdom</option>
                  <option value="CA">Canada</option>
                  <option value="AU">Australia</option>
                  <option value="DE">Germany</option>
                  <option value="FR">France</option>
                  <option value="JP">Japan</option>
                </select>
              </div>
              <div>
                <label htmlFor="prof-lang" className="label">Language</label>
                <select
                  id="prof-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="input"
                >
                  <option value="en">English</option>
                  <option value="te">Telugu</option>
                  <option value="hi">Hindi</option>
                  <option value="ta">Tamil</option>
                  <option value="kn">Kannada</option>
                  <option value="ml">Malayalam</option>
                  <option value="es">Spanish</option>
                  <option value="fr">French</option>
                  <option value="de">German</option>
                  <option value="ja">Japanese</option>
                </select>
              </div>
              <div>
                <label htmlFor="prof-gender" className="label">Gender</label>
                <select
                  id="prof-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as GenderOption)}
                  className="input"
                >
                  <option value={GenderOption.UNSPECIFIED}>Prefer not to say</option>
                  <option value={GenderOption.FEMALE}>Female</option>
                  <option value={GenderOption.MALE}>Male</option>
                  <option value={GenderOption.NON_BINARY}>Non-Binary</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <GlassButton variant="secondary" onClick={() => setEditing(false)}>
                Cancel
              </GlassButton>
              <GlassButton type="submit" variant="primary" isLoading={saving}>
                Save Changes
              </GlassButton>
            </div>
          </form>
        </GlassCard>
      )}
    </PageTransition>
  );
}
