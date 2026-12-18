import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, AlertCircle, CreditCard, Loader2 } from 'lucide-react';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';
import { apiUrl } from '../utils/api';

interface PaymentTx {
  id: string;
  provider: string;
  amountCents: number;
  currency: string;
  status: string;
  description: string | null;
  createdAt: string;
}

export function PaymentPage() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [verifyState, setVerifyState] = useState<'idle' | 'verifying' | 'verified' | 'canceled' | 'failed'>(
    searchParams.get('canceled') === '1'
      ? 'canceled'
      : searchParams.get('session_id')
      ? 'verifying'
      : 'idle'
  );
  const [verifyError, setVerifyError] = useState('');

  useEffect(() => {
    const provider = searchParams.get('provider');
    const sessionId = searchParams.get('session_id');
    if (provider !== 'STRIPE' || !sessionId) return;

    fetch(apiUrl('/api/payments/verify'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ provider: 'STRIPE', sessionId }),
    })
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          setVerifyState('verified');
          void queryClient.invalidateQueries({ queryKey: ['membership', 'status'] });
          void queryClient.invalidateQueries({ queryKey: ['payments', 'history'] });
          void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
        } else {
          setVerifyState('failed');
          setVerifyError(json.error?.message || 'Unable to verify payment with gateway.');
        }
      })
      .catch(() => {
        setVerifyState('failed');
        setVerifyError('Network error while verifying checkout session.');
      });
  }, [queryClient, searchParams]);

  const { data: historyData, isLoading } = useQuery<PaymentTx[]>({
    queryKey: ['payments', 'history'],
    queryFn: async () => {
      const res = await fetch(apiUrl('/api/payments/history'), { credentials: 'include' });
      const json = await res.json();
      return json?.data?.transactions ?? [];
    },
  });

  return (
    <PageTransition className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Payments & Billing</h1>
          <p className="text-sm text-ink-secondary">
            All payments are server-verified via Stripe or Razorpay before unlocking membership.
          </p>
        </div>
        <Link to="/membership" className="btn-primary px-5 py-2.5 text-sm">
          Membership Plan
        </Link>
      </div>

      {verifyState === 'verifying' && (
        <GlassCard variant="cream" padding="md" className="flex items-center gap-3">
          <Loader2 className="w-5 h-5 text-accent-600 animate-spin" />
          <p className="text-sm font-medium text-ink">Verifying your payment directly with Stripe…</p>
        </GlassCard>
      )}

      {verifyState === 'verified' && (
        <GlassCard variant="cream" padding="md" className="flex flex-wrap items-center justify-between gap-4 border-emerald-200">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <p className="text-sm font-semibold text-ink">Payment verified! Your membership is now active.</p>
          </div>
          <Link to="/subscription" className="btn-secondary px-4 py-2 text-xs">
            View Subscription
          </Link>
        </GlassCard>
      )}

      {verifyState === 'canceled' && (
        <GlassCard variant="cream" padding="md" className="flex items-center gap-3 border-amber-200">
          <AlertCircle className="w-5 h-5 text-amber-600" />
          <p className="text-sm text-ink">Checkout was canceled. No charge was verified.</p>
        </GlassCard>
      )}

      {verifyState === 'failed' && (
        <GlassCard variant="cream" padding="md" className="flex items-center gap-3 border-red-200">
          <AlertCircle className="w-5 h-5 text-red-600" />
          <p className="text-sm text-red-700">{verifyError}</p>
        </GlassCard>
      )}

      <GlassCard variant="elevated" padding="lg" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <CreditCard className="w-5 h-5 text-accent-600" />
          <h2 className="font-display text-xl font-semibold text-ink">Transaction History</h2>
        </div>

        {isLoading ? (
          <p className="text-sm text-ink-secondary py-6">Loading transactions…</p>
        ) : !historyData || historyData.length === 0 ? (
          <div className="rounded-2xl bg-cream dark:bg-slate-800/80 border border-border p-8 text-center text-sm text-ink-secondary">
            No payment transactions recorded on this account yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border text-ink-secondary">
                  <th className="py-3 pr-4 font-medium">Date</th>
                  <th className="py-3 pr-4 font-medium">Provider</th>
                  <th className="py-3 pr-4 font-medium">Description</th>
                  <th className="py-3 pr-4 font-medium">Amount</th>
                  <th className="py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {historyData.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 pr-4 text-ink-secondary">
                      {new Date(tx.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 pr-4 font-medium text-ink">{tx.provider}</td>
                    <td className="py-3 pr-4 text-ink-secondary">{tx.description || 'Membership'}</td>
                    <td className="py-3 pr-4 font-semibold text-ink">
                      {tx.currency === 'INR'
                        ? `₹${(tx.amountCents / 100).toFixed(0)} INR`
                        : `$${(tx.amountCents / 100).toFixed(2)} ${tx.currency}`}
                    </td>
                    <td className="py-3">
                      <GlassBadge
                        tone={
                          tx.status === 'SUCCEEDED'
                            ? 'success'
                            : tx.status === 'FAILED'
                            ? 'danger'
                            : 'neutral'
                        }
                      >
                        {tx.status}
                      </GlassBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </PageTransition>
  );
}
