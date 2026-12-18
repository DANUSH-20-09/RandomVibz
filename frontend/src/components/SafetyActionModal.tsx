import { useState } from 'react';
import { Flag, Ban, X, CheckCircle2 } from 'lucide-react';
import { ReportReason } from '@randomvibz/shared';
import { GlassCard, GlassButton } from './ui';
import { apiFetch, setStoredAccessToken } from '../utils/api';

interface SafetyActionModalProps {
  isOpen: boolean;
  targetId: string;
  targetName: string;
  onClose: () => void;
  onBlocked: () => void;
}

const REPORT_REASONS: Array<{ value: ReportReason; label: string }> = [
  { value: ReportReason.HARASSMENT, label: 'Harassment or Bullying' },
  { value: ReportReason.INAPPROPRIATE_BEHAVIOR, label: 'Inappropriate Conduct' },
  { value: ReportReason.NUDITY, label: 'Nudity or Sexual Content' },
  { value: ReportReason.VIOLENCE, label: 'Threats or Violence' },
  { value: ReportReason.UNDERAGE, label: 'Suspected Underage User (<18)' },
  { value: ReportReason.SPAM, label: 'Spam or Automated Bot' },
  { value: ReportReason.OTHER, label: 'Other Policy Violation' },
];

/**
 * Shared in-session Report & Block modal used by VideoChatPage and TextChatPage.
 */
export function SafetyActionModal({
  isOpen,
  targetId,
  targetName,
  onClose,
  onBlocked,
}: SafetyActionModalProps) {
  const [reason, setReason] = useState<ReportReason>(ReportReason.HARASSMENT);
  const [description, setDescription] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async () => {
    setError('');
    setSubmitting(true);

    try {
      const submitReport = () =>
        apiFetch('/api/safety/report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetId,
            reason,
            description: description.trim() || undefined,
          }),
        });

      let reportRes = await submitReport();
      if (reportRes.status === 401) {
        const guestRes = await apiFetch('/api/auth/guest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confirmAdult: true, acceptTerms: true, language: 'en' }),
        });
        const guestJson = await guestRes.json().catch(() => null);
        if (guestJson?.data?.tokens?.accessToken) {
          setStoredAccessToken(guestJson.data.tokens.accessToken);
          reportRes = await submitReport();
        }
      }

      const reportJson = await reportRes.json();
      if (!reportRes.ok || !reportJson.success) {
        throw new Error(reportJson.error?.message || 'Unable to file report.');
      }

      if (alsoBlock) {
        onBlocked();
      } else {
        setSubmitted(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete safety action.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="safety-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/15 backdrop-blur-md"
    >
      <GlassCard variant="elevated" padding="lg" className="max-w-md w-full space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="safety-modal-title" className="font-display text-xl font-bold text-ink">
              Report or Block {targetName}
            </h2>
            <p className="text-xs text-ink-secondary mt-1">
              Your account remains completely private when reporting or blocking.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close safety dialog"
            className="p-2 rounded-xl hover:bg-cement-50 text-ink-secondary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="py-4 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <p className="text-sm font-semibold text-ink">Report received by moderation</p>
            <GlassButton variant="primary" onClick={onClose}>
              Done
            </GlassButton>
          </div>
        ) : (
          <div className="space-y-4">
            {error && (
              <div className="p-3 rounded-2xl bg-red-50 dark:bg-rose-950/75 border border-red-200 dark:border-rose-500/35 text-xs text-red-700 dark:text-rose-200">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="report-reason" className="label">Reason</label>
              <select
                id="report-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value as ReportReason)}
                className="input"
              >
                {REPORT_REASONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="report-desc" className="label">Additional Details (Optional)</label>
              <textarea
                id="report-desc"
                rows={3}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Briefly describe what happened…"
                className="input resize-none"
              />
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-cream/95 dark:bg-slate-800/80 border border-white/85 dark:border-white/15 shadow-glass-sm cursor-pointer text-xs text-ink">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
                className="h-4 w-4 accent-accent-600"
              />
              <span>Immediately disconnect & block from future matches</span>
            </label>

            <div className="flex flex-wrap justify-between gap-2 pt-2">
              <GlassButton
                variant="outline"
                size="sm"
                leftIcon={<Ban className="w-4 h-4" />}
                onClick={onBlocked}
              >
                Block Only
              </GlassButton>
              <div className="flex gap-2">
                <GlassButton variant="secondary" size="sm" onClick={onClose}>
                  Cancel
                </GlassButton>
                <GlassButton
                  variant="danger"
                  size="sm"
                  isLoading={submitting}
                  leftIcon={<Flag className="w-4 h-4" />}
                  onClick={handleSubmit}
                >
                  Submit Report
                </GlassButton>
              </div>
            </div>
          </div>
        )}
      </GlassCard>
    </div>
  );
}
