import { apiUrl } from './api';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (res: unknown) => void) => void;
    };
  }
}

let razorpayLoader: Promise<void> | null = null;

function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay requires a browser window'));
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  if (razorpayLoader) return razorpayLoader;

  razorpayLoader = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      razorpayLoader = null;
      reject(new Error('Unable to load Razorpay Checkout JS. Check your network connection.'));
    };
    document.body.appendChild(script);
  });

  return razorpayLoader;
}

export interface RazorpayModalParams {
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  durationLabel: string;
  preferredMethod?: 'UPI' | 'CARD' | 'WALLET';
  customerEmail?: string;
  customerName?: string;
  onVerified: () => void;
  onFailed: (message: string) => void;
  onDismiss?: () => void;
}

export async function openRazorpayModal(params: RazorpayModalParams): Promise<void> {
  await loadRazorpayCheckoutScript();
  const RazorpayCtor = window.Razorpay;
  if (!RazorpayCtor) {
    throw new Error('Razorpay Checkout SDK unavailable.');
  }

  const isUpiPreferred = params.preferredMethod === 'UPI';

  const rzp = new RazorpayCtor({
    key: params.keyId,
    amount: params.amount,
    currency: params.currency,
    name: 'RandomVibz Plus',
    description: `RandomVibz Plus (${params.durationLabel})`,
    order_id: params.orderId,
    prefill: {
      email: params.customerEmail || undefined,
      name: params.customerName || undefined,
    },
    config: {
      display: {
        blocks: {
          upi: {
            name: 'UPI Apps (PhonePe, GPay, Paytm, BHIM)',
            instruments: [{ method: 'upi' }],
          },
          cards: {
            name: 'Cards, Netbanking & Wallets',
            instruments: [{ method: 'card' }, { method: 'netbanking' }, { method: 'wallet' }],
          },
        },
        sequence: isUpiPreferred ? ['block.upi', 'block.cards'] : ['block.cards', 'block.upi'],
        preferences: { show_default_blocks: true },
      },
    },
    modal: {
      ondismiss: () => {
        params.onDismiss?.();
      },
    },
    handler: async (response: {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    }) => {
      try {
        const res = await fetch(apiUrl('/api/payments/verify'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            provider: 'RAZORPAY',
            orderId: response.razorpay_order_id || params.orderId,
            paymentId: response.razorpay_payment_id || '',
            signature: response.razorpay_signature || '',
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          params.onFailed(json?.error?.message || 'Payment signature verification failed.');
          return;
        }
        params.onVerified();
      } catch (err) {
        params.onFailed(err instanceof Error ? err.message : 'Unable to verify payment.');
      }
    },
  });

  rzp.on('payment.failed', (failure: unknown) => {
    const errObj = failure as { error?: { description?: string } };
    params.onFailed(errObj?.error?.description || 'Payment failed or was cancelled.');
  });

  rzp.open();
}
