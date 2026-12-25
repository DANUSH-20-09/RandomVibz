import { useState, FormEvent } from 'react';
import { Mail, KeyRound, User, Loader2, ArrowRight, RotateCcw } from 'lucide-react';
import type { UserProfile } from '@randomvibz/shared';
import { useAuth } from '../hooks/useAuth';
import { useGeoLocation } from '../hooks/useGeoLocation';
import { getSavedDisplayName, DISPLAY_NAME_STORAGE_KEY } from '../utils/displayName';
import { TurnstileWidget } from './TurnstileWidget';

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
  const { requestEmailOtp, verifyEmailOtp } = useAuth();
  const { geo } = useGeoLocation();

  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [displayName, setDisplayName] = useState(() => getSavedDisplayName() || '');
  const [confirmAdult, setConfirmAdult] = useState(true);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [localError, setLocalError] = useState('');

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setStatusNote('');

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Please enter a valid Email ID.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await requestEmailOtp({
        email: trimmedEmail,
        turnstileToken: turnstileToken || undefined,
      });
      setStatusNote(res.message);
      setStep('verify');
      setOtpCode('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send verification code.';
      setLocalError(msg);
      onError?.(msg);
      setTurnstileToken(null);
      setTurnstileResetKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError('');

    const trimmedCode = otpCode.trim();
    if (!/^\d{6}$/.test(trimmedCode)) {
      setLocalError('Please enter the 6-digit verification code sent to your Mail ID.');
      return;
    }
    if (!confirmAdult) {
      setLocalError('You must confirm that you are 18 or older.');
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = displayName.trim();
    if (trimmedName.length >= 2 && /^[a-zA-Z0-9 _]{2,24}$/.test(trimmedName)) {
      try {
        window.localStorage?.setItem(DISPLAY_NAME_STORAGE_KEY, trimmedName);
      } catch {
        // Ignore storage write restriction
      }
    }

    setSubmitting(true);
    try {
      const signedInUser = await verifyEmailOtp({
        email: trimmedEmail,
        code: trimmedCode,
        displayName: trimmedName.length >= 2 ? trimmedName : undefined,
        confirmAdult: true,
        country: geo.countryCode,
        language: 'en',
      });
      onSuccess?.(signedInUser);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification failed. Check your 6-digit code.';
      setLocalError(msg);
      onError?.(msg);
      setTurnstileToken(null);
      setTurnstileResetKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 text-left">
      {(title || subtitle) && (
        <div className="text-center space-y-1">
          {title && (
            <h2 id="plus-email-auth-title" className="font-display text-lg font-bold text-ink">
              {title}
            </h2>
          )}
          {subtitle && <p className="text-xs text-ink-secondary">{subtitle}</p>}
        </div>
      )}

      {statusNote && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-500/35 text-xs text-emerald-700 dark:text-emerald-200">
          {statusNote}
        </div>
      )}

      {localError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/75 border border-rose-200 dark:border-rose-500/35 text-xs text-rose-700 dark:text-rose-200"
        >
          {localError}
        </div>
      )}

      {step === 'request' ? (
        <form onSubmit={handleRequestOtp} className="space-y-3">
          <div>
            <label htmlFor="email-auth-input" className="label text-xs">
              Email ID (6-Digit OTP)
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

          {initialMode === 'register' && (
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

          <TurnstileWidget
            appearance="always"
            size="flexible"
            resetKey={turnstileResetKey}
            onToken={setTurnstileToken}
          />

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
            <span>{submitting ? 'Sending 6-Digit Code…' : 'Send 6-Digit Mail ID Code'}</span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-3">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span>
              Code sent to <strong className="text-ink">{email.trim().toLowerCase()}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setStep('request');
                setLocalError('');
                setStatusNote('');
                setTurnstileToken(null);
                setTurnstileResetKey((k) => k + 1);
              }}
              className="inline-flex items-center gap-1 text-accent-600 dark:text-indigo-300 font-semibold hover:underline"
            >
              <RotateCcw className="w-3 h-3" /> Change
            </button>
          </div>

          <div>
            <label htmlFor="email-otp-input" className="label text-xs">
              6-Digit Verification Code
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="email-otp-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                autoFocus
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                placeholder="123456"
                className="input pl-10 py-2.5 text-sm tracking-[0.25em] font-mono font-bold"
              />
            </div>
          </div>

          <label className="flex items-start gap-2 text-xs text-ink-secondary cursor-pointer pt-0.5">
            <input
              type="checkbox"
              checked={confirmAdult}
              onChange={(e) => setConfirmAdult(e.target.checked)}
              className="mt-0.5 rounded border-border-subtle text-accent-500 focus:ring-accent-500"
            />
            <span>I confirm I am 18+ and accept the Terms &amp; Privacy Policy.</span>
          </label>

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
            <span>{submitting ? 'Verifying…' : 'Verify Code & Sign In'}</span>
          </button>
        </form>
      )}
    </div>
  );
}
