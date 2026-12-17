import { useState, FormEvent } from 'react';
import { Send, CheckCircle2, Mail, ShieldAlert } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { GlassCard, GlassBadge, GlassButton, PageTransition } from '../components/ui';

export function ContactPage() {
  const { user } = useAuth();
  const [name, setName] = useState(user?.displayName || user?.username || '');
  const [email, setEmail] = useState(user?.email || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name, email, subject, message }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Unable to send your message right now.');
      }

      setSubmittedId(data.data?.submissionId || 'received');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send your message.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageTransition className="max-w-4xl mx-auto space-y-8">
      <div className="text-center space-y-3">
        <GlassBadge tone="accent">Contact RandomVibz</GlassBadge>
        <h1 className="font-display text-4xl font-bold text-ink">Get in touch</h1>
        <p className="text-ink-secondary max-w-xl mx-auto">
          Reach out for safety reports, moderation appeals, billing support, or general inquiries.
        </p>
      </div>

      <div className="grid md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-5 space-y-4">
          <GlassCard variant="cream" padding="lg" className="space-y-4">
            <div className="w-10 h-10 rounded-2xl bg-white border border-border flex items-center justify-center">
              <Mail className="w-5 h-5 text-accent-600" />
            </div>
            <h2 className="font-display text-lg font-semibold text-ink">Direct Channels</h2>
            <div className="space-y-2 text-sm text-ink-secondary">
              <p>
                General Support: <span className="font-medium text-ink">support@randomvibz.com</span>
              </p>
              <p>
                Safety & Appeals: <span className="font-medium text-ink">safety@randomvibz.com</span>
              </p>
              <p>
                Billing Inquiries: <span className="font-medium text-ink">billing@randomvibz.com</span>
              </p>
            </div>
          </GlassCard>

          <GlassCard variant="default" padding="md" className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <ShieldAlert className="w-4 h-4 text-accent-600" />
              <span>Abuse during a live call?</span>
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Use the in-session Report & Block button directly so the active session ID and partner reference attach immediately for moderation review.
            </p>
          </GlassCard>
        </div>

        <GlassCard variant="elevated" padding="lg" className="md:col-span-7">
          {submittedId ? (
            <div className="text-center py-8 space-y-4">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              </div>
              <h2 className="font-display text-2xl font-bold text-ink">Message received</h2>
              <p className="text-sm text-ink-secondary">
                Reference ID: <code className="font-mono text-ink">{submittedId}</code>. Our team will respond via email.
              </p>
              <GlassButton variant="secondary" onClick={() => setSubmittedId(null)}>
                Send another message
              </GlassButton>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-ink">Send us a message</h2>

              {error && (
                <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="label">Full Name</label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="input"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="label">Email Address</label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="input"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-subject" className="label">Subject</label>
                <input
                  id="contact-subject"
                  type="text"
                  required
                  minLength={3}
                  maxLength={180}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Membership question, appeal, or bug report"
                  className="input"
                />
              </div>

              <div>
                <label htmlFor="contact-message" className="label">Message</label>
                <textarea
                  id="contact-message"
                  required
                  minLength={10}
                  maxLength={4000}
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share clear details (minimum 10 characters)…"
                  className="input resize-none"
                />
              </div>

              <GlassButton
                type="submit"
                variant="primary"
                size="md"
                isLoading={isSubmitting}
                rightIcon={<Send className="w-4 h-4" />}
              >
                Submit Inquiry
              </GlassButton>
            </form>
          )}
        </GlassCard>
      </div>
    </PageTransition>
  );
}
