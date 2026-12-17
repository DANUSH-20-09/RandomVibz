import { useState, FormEvent } from 'react';
import { Mail, Lock, Eye, EyeOff, User, Loader2, ArrowRight } from 'lucide-react';
import type { UserProfile } from '@randomvibz/shared';
import { useAuth } from '../hooks/useAuth';
import { useGeoLocation } from '../hooks/useGeoLocation';
import { getSavedDisplayName, DISPLAY_NAME_STORAGE_KEY } from '../utils/displayName';

interface EmailAuthFormProps {
  initialMode?: 'login' | 'register';
  title?: string;
  subtitle?: string;
  onSuccess?: (user: UserProfile) => void;
  onError?: (message: string) => void;
}

export function EmailAuthForm({
  initialMode = 'login',
  title,
  subtitle,
  onSuccess,
  onError,
}: EmailAuthFormProps) {
  const { emailLogin, emailRegister } = useAuth();
  const { geo } = useGeoLocation();

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState(() => getSavedDisplayName() || '');
  const [confirmAdult, setConfirmAdult] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError('');

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < (mode === 'register' ? 8 : 1)) {
      setLocalError(
        mode === 'register'
          ? 'Password must be at least 8 characters.'
          : 'Please enter your password.'
      );
      return;
    }
    if (mode === 'register' && !confirmAdult) {
      setLocalError('You must confirm that you are 18 or older.');
      return;
    }

    setSubmitting(true);
    try {
      let signedInUser: UserProfile;
      if (mode === 'login') {
        signedInUser = await emailLogin({ email: trimmedEmail, password });
      } else {
        const trimmedName = displayName.trim();
        if (trimmedName.length >= 2 && /^[a-zA-Z0-9 _]{2,24}$/.test(trimmedName)) {
          try {
            window.localStorage?.setItem(DISPLAY_NAME_STORAGE_KEY, trimmedName);
          } catch {
            // Ignore storage restriction
          }
        }
        signedInUser = await emailRegister({
          email: trimmedEmail,
          password,
          displayName: trimmedName.length >= 2 ? trimmedName : undefined,
          confirmAdult: true,
          country: geo.countryCode,
          language: 'en',
        });
      }
      onSuccess?.(signedInUser);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to authenticate with email.';
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 text-left">
      {(title || subtitle) && (
        <div className="text-center space-y-1">
          {title && <h2 className="font-display text-lg font-bold text-ink">{title}</h2>}
          {subtitle && <p className="text-xs text-ink-secondary">{subtitle}</p>}
        </div>
      )}

      {/* Mode Switch Tabs */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-cream/90 dark:bg-slate-800/80 border border-white/80 dark:border-white/15">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setLocalError('');
          }}
          className={`py-2 rounded-xl text-xs font-semibold transition-all ${
            mode === 'login'
              ? 'bg-accent-500 text-white shadow-accent-soft'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          Mail ID Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setLocalError('');
          }}
          className={`py-2 rounded-xl text-xs font-semibold transition-all ${
            mode === 'register'
              ? 'bg-accent-500 text-white shadow-accent-soft'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          Create Mail Account
        </button>
      </div>

      {localError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/75 border border-rose-200 dark:border-rose-500/35 text-xs text-rose-700 dark:text-rose-200"
        >
          {localError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="email-auth-input" className="label text-xs">
            Email ID
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="email-auth-input"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="input pl-10 py-2.5 text-sm"
            />
          </div>
        </div>

        {mode === 'register' && (
          <div>
            <label htmlFor="email-displayname-input" className="label text-xs">
              Display Name (optional)
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="email-displayname-input"
                type="text"
                maxLength={24}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="How strangers see you (e.g. Aarav_99)"
                className="input pl-10 py-2.5 text-sm"
              />
            </div>
          </div>
        )}

        <div>
          <label htmlFor="email-password-input" className="label text-xs">
            Password {mode === 'register' ? '(min 8 chars)' : ''}
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="email-password-input"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={mode === 'register' ? 8 : 1}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Create a password (8+ chars)' : 'Enter password'}
              className="input pl-10 pr-10 py-2.5 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mode === 'register' && (
          <label className="flex items-start gap-2 text-xs text-ink-secondary cursor-pointer pt-0.5">
            <input
              type="checkbox"
              checked={confirmAdult}
              onChange={(e) => setConfirmAdult(e.target.checked)}
              className="mt-0.5 rounded border-border-subtle text-accent-500 focus:ring-accent-500"
            />
            <span>I confirm I am 18+ and accept the Terms &amp; Privacy Policy.</span>
          </label>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="btn-primary w-full py-2.5 text-sm gap-2"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ArrowRight className="w-4 h-4" />
          )}
          <span>
            {mode === 'login'
              ? submitting
                ? 'Signing in…'
                : 'Sign In with Mail ID'
              : submitting
              ? 'Creating account…'
              : 'Create Account with Mail ID'}
          </span>
        </button>
      </form>
    </div>
  );
}
