import { useState, FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ShieldCheck, ArrowRight } from 'lucide-react';
import { GenderOption } from '@randomvibz/shared';
import { useAuth } from '../hooks/useAuth';
import { GlassCard, GlassBadge, GlassButton, PageTransition } from '../components/ui';

export function OnboardingPage() {
  const { user, completeOnboarding } = useAuth();
  const navigate = useNavigate();

  const [dateOfBirth, setDateOfBirth] = useState('');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [country, setCountry] = useState(user?.country || '');
  const [language, setLanguage] = useState(user?.language || 'en');
  const [gender, setGender] = useState<GenderOption>(user?.gender || GenderOption.UNSPECIFIED);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  if (user?.isAdult && user?.onboardingCompleted) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSaving(true);

    try {
      await completeOnboarding({
        dateOfBirth,
        acceptTerms: true,
        displayName: displayName.trim() || undefined,
        country: country || undefined,
        language,
        gender,
      });
      navigate('/match');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete onboarding.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PageTransition className="py-8">
      <div className="max-w-xl mx-auto">
        <GlassCard variant="elevated" padding="lg" className="space-y-6">
          <div className="space-y-2">
            <GlassBadge tone="accent">18+ Age Verification & Setup</GlassBadge>
            <h1 className="font-display text-3xl font-bold text-ink">
              Complete your profile
            </h1>
            <p className="text-sm text-ink-secondary">
              One quick verification unlocks random Video Calls and Text Chat on RandomVibz.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="dob" className="label">Date of Birth (18+ Required)</label>
              <input
                id="dob"
                type="date"
                required
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                max={new Date().toISOString().split('T')[0]}
                className="input"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="displayName" className="label">Display Name</label>
                <input
                  id="displayName"
                  type="text"
                  minLength={2}
                  maxLength={50}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Shown to matches"
                  className="input"
                />
              </div>

              <div>
                <label htmlFor="language" className="label">Preferred Language</label>
                <select
                  id="language"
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
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="country" className="label">Country (Optional)</label>
                <select
                  id="country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="input"
                >
                  <option value="">Global / Prefer not to say</option>
                  <option value="US">United States</option>
                  <option value="IN">India</option>
                  <option value="GB">United Kingdom</option>
                  <option value="CA">Canada</option>
                  <option value="AU">Australia</option>
                  <option value="DE">Germany</option>
                  <option value="FR">France</option>
                  <option value="JP">Japan</option>
                  <option value="SG">Singapore</option>
                </select>
              </div>

              <div>
                <label htmlFor="gender" className="label">Gender (Optional)</label>
                <select
                  id="gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as GenderOption)}
                  className="input"
                >
                  <option value={GenderOption.UNSPECIFIED}>Prefer not to say</option>
                  <option value={GenderOption.FEMALE}>Female</option>
                  <option value={GenderOption.MALE}>Male</option>
                  <option value={GenderOption.NON_BINARY}>Non-Binary</option>
                </select>
                <p className="mt-1 text-[11px] text-ink-secondary">
                  Required only if using verified Girls-Only matching membership benefits.
                </p>
              </div>
            </div>

            <label className="flex items-start gap-3 p-4 rounded-2xl bg-cream dark:bg-slate-800/80 border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                required
                className="mt-1 h-4 w-4 rounded border-border accent-accent-600"
              />
              <span className="text-xs text-ink leading-relaxed">
                I confirm I am at least <strong>18 years old</strong> and agree to the{' '}
                <Link to="/terms" className="text-accent-700 dark:text-accent-300 underline">Terms of Service</Link>,{' '}
                <Link to="/privacy" className="text-accent-700 dark:text-accent-300 underline">Privacy Policy</Link>, and{' '}
                <Link to="/guidelines" className="text-accent-700 dark:text-accent-300 underline">Community Guidelines</Link>.
              </span>
            </label>

            <GlassButton
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isSaving}
              disabled={!acceptTerms || !dateOfBirth}
              leftIcon={<ShieldCheck className="w-4 h-4" />}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Verify 18+ & Continue
            </GlassButton>
          </form>
        </GlassCard>
      </div>
    </PageTransition>
  );
}
