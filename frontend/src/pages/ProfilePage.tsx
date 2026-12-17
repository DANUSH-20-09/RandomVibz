import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';

const COUNTRIES = [
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'CA', name: 'Canada' },
  { code: 'AU', name: 'Australia' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'JP', name: 'Japan' },
  { code: 'BR', name: 'Brazil' },
  { code: 'IN', name: 'India' },
  { code: 'MX', name: 'Mexico' },
  { code: 'ES', name: 'Spain' },
  { code: 'IT', name: 'Italy' },
  { code: 'KR', name: 'South Korea' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'SG', name: 'Singapore' },
  { code: 'OTHER', name: 'Other' },
];

const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'ja', name: 'Japanese' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ko', name: 'Korean' },
  { code: 'zh', name: 'Chinese' },
  { code: 'it', name: 'Italian' },
  { code: 'ru', name: 'Russian' },
  { code: 'ar', name: 'Arabic' },
  { code: 'hi', name: 'Hindi' },
  { code: 'nl', name: 'Dutch' },
  { code: 'tr', name: 'Turkish' },
  { code: 'pl', name: 'Polish' },
];

export function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    username: user?.username || '',
    avatarUrl: user?.avatarUrl || '',
    country: user?.country || '',
    language: user?.language || 'en',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  const handleChange = (name: string, value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.username) {
      newErrors.username = 'Username is required';
    } else if (formData.username.length < 3) {
      newErrors.username = 'Username must be at least 3 characters';
    } else if (formData.username.length > 30) {
      newErrors.username = 'Username must be less than 30 characters';
    } else if (!/^[a-zA-Z0-9_]+$/.test(formData.username)) {
      newErrors.username = 'Username can only contain letters, numbers, and underscores';
    }

    if (formData.avatarUrl && !/^https?:\/\/.+/.test(formData.avatarUrl)) {
      newErrors.avatarUrl = 'Please enter a valid URL';
    }

    if (formData.country && formData.country.length !== 2) {
      newErrors.country = 'Invalid country code';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    setIsSaving(true);
    try {
      await updateProfile({
        username: formData.username,
        avatarUrl: formData.avatarUrl || null,
        country: formData.country || null,
        language: formData.language,
      });
      setIsEditing(false);
    } catch (err: any) {
      if (err.message.includes('USERNAME_TAKEN')) {
        setErrors({ username: 'Username already taken' });
      } else {
        setErrors({ form: err.message || 'Failed to update profile' });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setFormData({
      username: user?.username || '',
      avatarUrl: user?.avatarUrl || '',
      country: user?.country || '',
      language: user?.language || 'en',
    });
    setErrors({});
    setIsEditing(false);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      {/* Profile Header */}
      <div className="card-neon p-6 md:p-8 text-center">
        <div className="relative w-32 h-32 mx-auto mb-6">
          {formData.avatarUrl ? (
            <img
              src={formData.avatarUrl}
              alt={formData.username}
              className="w-full h-full rounded-full object-cover border-4 border-primary-500/30"
            />
          ) : (
            <div className="w-full h-full rounded-full bg-gradient-to-br from-primary-500 to-pink-500 flex items-center justify-center border-4 border-primary-500/30">
              <span className="text-4xl font-bold text-white">{formData.username?.[0]?.toUpperCase() || 'U'}</span>
            </div>
          )}
          {isEditing && (
            <label className="absolute bottom-0 right-0 w-10 h-10 rounded-full bg-primary-600 text-white flex items-center justify-center cursor-pointer hover:scale-105 transition-transform">
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  // In production, upload to cloud storage
                  // For now, use object URL
                  handleChange('avatarUrl', URL.createObjectURL(file));
                }
              }} />
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </label>
          )}
        </div>

        <h1 className="font-display text-3xl font-bold mb-2">
          @{formData.username}
          {isEditing && (
            <span className="ml-2 text-sm font-normal text-dark-100">(editing)</span>
          )}
        </h1>

        <div className="flex items-center justify-center gap-4 text-sm text-dark-100">
          {formData.country && (
            <span className="flex items-center gap-1 px-3 py-1 rounded-full bg-dark-300/50">
              <span className="text-lg">{getCountryFlag(formData.country)}</span>
              {COUNTRIES.find(c => c.code === formData.country)?.name || formData.country}
            </span>
          )}
          <span className="flex items-center gap-1 px-3 py-1 rounded-full bg-dark-300/50">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            {LANGUAGES.find(l => l.code === formData.language)?.name || formData.language}
          </span>
        </div>

        {!isEditing && (
          <div className="mt-4 flex gap-3">
            <button onClick={() => setIsEditing(true)} className="btn-secondary">
              Edit Profile
            </button>
          </div>
        )}
      </div>

      {/* Profile Form */}
      <div className="card p-6 md:p-8">
        <h2 className="font-display text-xl font-bold mb-6">
          {isEditing ? 'Edit Profile' : 'Profile Information'}
        </h2>

        {errors.form && (
          <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm" role="alert">
            {errors.form}
          </div>
        )}

        <form onSubmit={(e) => { e.preventDefault(); handleSave(); }} className="space-y-6" noValidate>
          <div>
            <label htmlFor="username" className="label">Username</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-dark-100">@</span>
              <input
                id="username"
                type="text"
                value={formData.username}
                onChange={(e) => handleChange('username', e.target.value)}
                className={`input pl-10 ${errors.username ? 'input-error' : ''}`}
                disabled={!isEditing}
                minLength={3}
                maxLength={30}
                pattern="[a-zA-Z0-9_]+"
                required
              />
            </div>
            {errors.username && <p className="mt-1 text-sm text-red-400" role="alert">{errors.username}</p>}
          </div>

          <div>
            <label htmlFor="avatarUrl" className="label">Profile Picture URL</label>
            <input
              id="avatarUrl"
              type="url"
              value={formData.avatarUrl}
              onChange={(e) => handleChange('avatarUrl', e.target.value)}
              className={`input ${errors.avatarUrl ? 'input-error' : ''}`}
              placeholder="https://example.com/avatar.jpg"
              disabled={!isEditing}
            />
            {errors.avatarUrl && <p className="mt-1 text-sm text-red-400" role="alert">{errors.avatarUrl}</p>}
            <p className="mt-1 text-xs text-dark-200">Enter a direct image URL (HTTPS recommended)</p>
          </div>

          <div className="grid sm:grid-cols-2 gap-6">
            <div>
              <label htmlFor="country" className="label">Country</label>
              <select
                id="country"
                value={formData.country}
                onChange={(e) => handleChange('country', e.target.value)}
                className={`input ${errors.country ? 'input-error' : ''}`}
                disabled={!isEditing}
              >
                <option value="">Not specified</option>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="language" className="label">Language</label>
              <select
                id="language"
                value={formData.language}
                onChange={(e) => handleChange('language', e.target.value)}
                className="input"
                disabled={!isEditing}
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.name}</option>
                ))}
              </select>
            </div>
          </div>

          {isEditing && (
            <div className="flex gap-3 pt-4 border-t border-dark-300">
              <button type="submit" className="btn-primary flex-1" disabled={isSaving}>
                {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
              <button type="button" onClick={handleCancel} className="btn-secondary flex-1">
                Cancel
              </button>
            </div>
          )}

          {!isEditing && (
            <div className="pt-4 border-t border-dark-300">
              <div className="text-center text-dark-100">
                <p>Member since {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}</p>
              </div>
            </div>
          )}
        </form>
      </div>

      {/* Privacy & Safety Settings */}
      <div className="card p-6 md:p-8">
        <h2 className="font-display text-xl font-bold mb-6">Privacy & Safety</h2>
        <div className="space-y-6">
          <div className="flex items-center justify-between p-4 bg-dark-300/30 rounded-xl">
            <div>
              <h3 className="font-medium">Show my country</h3>
              <p className="text-dark-100 text-sm">Display your country to chat partners</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" className="sr-only peer" defaultChecked />
              <div className="w-11 h-6 bg-dark-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-500/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
            </label>
          </div>

          <div className="flex items-center justify-between p-4 bg-dark-300/30 rounded-xl">
            <div>
              <h3 className="font-medium">Show my language</h3>
              <p className="text-dark-100 text-sm">Display your language to chat partners</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" className="sr-only peer" defaultChecked />
              <div className="w-11 h-6 bg-dark-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-500/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
            </label>
          </div>

          <div className="flex items-center justify-between p-4 bg-dark-300/30 rounded-xl">
            <div>
              <h3 className="font-medium">Allow random matching</h3>
              <p className="text-dark-100 text-sm">Be discoverable for random chat matches</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" className="sr-only peer" defaultChecked />
              <div className="w-11 h-6 bg-dark-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-500/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}

function getCountryFlag(countryCode: string): string {
  if (countryCode.length !== 2) return '🏳️';
  const codePoints = countryCode.toUpperCase().split('').map(char => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}