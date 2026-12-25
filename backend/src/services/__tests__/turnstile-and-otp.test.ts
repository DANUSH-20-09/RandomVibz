import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PaymentProvider, PaymentStatus, MembershipStatus, GenderOption } from '@prisma/client';
import { verifyTurnstileToken } from '../turnstile.js';
import { consumeRateLimit } from '../../utils/rate-limiter.js';
import { activateMembershipFromVerifiedPayment, syncMembershipExpiration } from '../payment.service.js';
import { moderateChatMessage } from '../moderation.js';
import { TurnCredentialService } from '../turn.js';
import { EmailDeliveryError, parseEmailFromAddress, sendOtpEmail } from '../../lib/email.js';
import { checkOriginAllowed, config } from '../../config.js';

describe('Cloudflare Turnstile, Rate Limiter, and Idempotent Plus Activation', () => {
  const originalEnv = config.NODE_ENV;
  const originalTurnstileSecret = config.CLOUDFLARE_TURNSTILE_SECRET_KEY;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    (config as { NODE_ENV: string }).NODE_ENV = originalEnv;
    (config as { CLOUDFLARE_TURNSTILE_SECRET_KEY?: string }).CLOUDFLARE_TURNSTILE_SECRET_KEY =
      originalTurnstileSecret;
  });

  it('skips Turnstile only in non-production when secret is unset, and requires secret/token in production', async () => {
    (config as { NODE_ENV: string }).NODE_ENV = 'test';
    (config as { CLOUDFLARE_TURNSTILE_SECRET_KEY?: string }).CLOUDFLARE_TURNSTILE_SECRET_KEY = undefined;

    const devRes = await verifyTurnstileToken({ token: undefined, remoteIp: '127.0.0.1' });
    expect(devRes.success).toBe(true);
    expect(devRes.skippedDev).toBe(true);

    (config as { NODE_ENV: string }).NODE_ENV = 'production';
    const prodUnconfigured = await verifyTurnstileToken({ token: 'abc' });
    expect(prodUnconfigured.success).toBe(false);
    expect(prodUnconfigured.code).toBe('TURNSTILE_NOT_CONFIGURED');

    (config as { CLOUDFLARE_TURNSTILE_SECRET_KEY?: string }).CLOUDFLARE_TURNSTILE_SECRET_KEY =
      'prod-secret-key';
    const prodMissingToken = await verifyTurnstileToken({ token: '' });
    expect(prodMissingToken.success).toBe(false);
    expect(prodMissingToken.code).toBe('TURNSTILE_REQUIRED');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true }),
    } as Response);

    const prodValid = await verifyTurnstileToken({ token: 'valid-token', remoteIp: '203.0.113.5' });
    expect(prodValid.success).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('enforces Redis-backed rate limit with safe in-memory fallback', async () => {
    const uniqueKey = `test_rl_${Date.now()}`;
    const r1 = await consumeRateLimit({ redis: null, key: uniqueKey, max: 2, windowSeconds: 60 });
    const r2 = await consumeRateLimit({ redis: null, key: uniqueKey, max: 2, windowSeconds: 60 });
    const r3 = await consumeRateLimit({ redis: null, key: uniqueKey, max: 2, windowSeconds: 60 });

    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('activates Plus idempotently (never grants duplicate passes for same payment ID) and clears isPlus on expiry', async () => {
    const existingMembership = {
      id: 'mem_1',
      userId: 'u_mail_1',
      status: MembershipStatus.ACTIVE,
      provider: PaymentProvider.RAZORPAY,
      currentPeriodEnd: new Date(Date.now() + 86400 * 1000),
    };

    const txMock = {
      paymentTransaction: {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce(null) // First call: not yet processed
          .mockResolvedValueOnce({ id: 'tx_1', status: PaymentStatus.SUCCEEDED }), // Duplicate call
        findUnique: vi.fn().mockResolvedValue(null),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        upsert: vi.fn().mockResolvedValue({ id: 'tx_1' }),
      },
      membership: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(existingMembership),
        upsert: vi.fn().mockResolvedValue(existingMembership),
      },
      user: {
        update: vi.fn().mockResolvedValue({
          email: 'plus@randomvibz.com',
          gender: GenderOption.FEMALE,
          genderConsentAt: new Date(),
        }),
      },
      premiumFeatures: {
        upsert: vi.fn().mockResolvedValue({}),
      },
    };

    const fakePrisma = {
      membershipConfig: {
        upsert: vi.fn().mockResolvedValue({
          id: 'cfg_1',
          slug: 'randomvibz-plus',
          name: 'RandomVibz Plus',
          pricePaiseInr: 20000,
          billingIntervalDays: 30,
          premiumBadgeEnabled: true,
          premiumAppearanceEnabled: true,
          enhancedVideoEnabled: true,
          girlsOnlyEnabled: true,
        }),
      },
      $transaction: vi.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
      membership: {
        findUnique: vi.fn().mockResolvedValue({
          ...existingMembership,
          currentPeriodEnd: new Date(Date.now() - 60000),
        }),
        update: vi.fn().mockResolvedValue({ ...existingMembership, status: MembershipStatus.EXPIRED }),
      },
      user: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      premiumFeatures: {
        upsert: vi.fn().mockResolvedValue({}),
      },
    };

    const first = await activateMembershipFromVerifiedPayment(fakePrisma as never, {
      userId: 'u_mail_1',
      provider: PaymentProvider.RAZORPAY,
      providerSessionId: 'order_123',
      providerPaymentId: 'pay_456',
      amountCents: 20000,
      currency: 'INR',
      durationTier: '1M',
      durationMs: 30 * 86400 * 1000,
      durationLabel: '1 Month',
    });
    expect(first.id).toBe('mem_1');
    expect(txMock.membership.upsert).toHaveBeenCalledTimes(1);
    expect(txMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ isPlus: true, plusTier: '1M' }),
      })
    );

    // Duplicate webhook / verify retry must NOT call membership.upsert again
    const dup = await activateMembershipFromVerifiedPayment(fakePrisma as never, {
      userId: 'u_mail_1',
      provider: PaymentProvider.RAZORPAY,
      providerSessionId: 'order_123',
      providerPaymentId: 'pay_456',
      amountCents: 20000,
      currency: 'INR',
      durationTier: '1M',
      durationMs: 30 * 86400 * 1000,
    });
    expect(dup.id).toBe('mem_1');
    expect(txMock.membership.upsert).toHaveBeenCalledTimes(1);

    // Expiry sets isPlus = false
    const expired = await syncMembershipExpiration(fakePrisma as never, 'u_mail_1');
    expect(expired?.status).toBe(MembershipStatus.EXPIRED);
    expect(fakePrisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u_mail_1' },
      data: { isPlus: false },
    });
  });

  it('allows CORS for randomvibz.com, www.randomvibz.com, and randomvibz-ebb8.vercel.app and detects TURN relay', () => {
    const origins = ['https://randomvibz.com'];
    expect(checkOriginAllowed('https://randomvibz.com', origins, 'production')).toBe(true);
    expect(checkOriginAllowed('https://www.randomvibz.com', origins, 'production')).toBe(true);
    expect(checkOriginAllowed('https://randomvibz-ebb8.vercel.app', origins, 'production')).toBe(true);
    expect(checkOriginAllowed('https://randomvibz-seb6.vercel.app', origins, 'production')).toBe(true);
    expect(checkOriginAllowed('https://evil-site.example.com', origins, 'production')).toBe(false);

    expect(
      TurnCredentialService.hasTurnRelay([
        { urls: ['stun:stun.l.google.com:19302'] },
      ])
    ).toBe(false);
    expect(
      TurnCredentialService.hasTurnRelay([
        { urls: ['stun:stun.l.google.com:19302'] },
        { urls: ['turns:standard.relay.metered.ca:443?transport=tcp'], username: 'u', credential: 'p' },
      ])
    ).toBe(true);

    expect(moderateChatMessage('Hello, nice to meet you!').allowed).toBe(true);
    expect(moderateChatMessage('Telugu songs rock').allowed).toBe(true);
    expect(moderateChatMessage('I will kill you').allowed).toBe(false);
    expect(moderateChatMessage('send nudes').allowed).toBe(false);
  });

  it('delivers OTP via Resend or Brevo HTTPS APIs and raises structured EmailDeliveryError on misconfiguration', async () => {
    expect(parseEmailFromAddress('RandomVibz <noreply@randomvibz.com>')).toEqual({
      name: 'RandomVibz',
      email: 'noreply@randomvibz.com',
    });

    const mutableCfg = config as {
      NODE_ENV: string;
      RESEND_API_KEY?: string;
      BREVO_API_KEY?: string;
      EMAIL_FROM: string;
    };
    const origResend = mutableCfg.RESEND_API_KEY;
    const origBrevo = mutableCfg.BREVO_API_KEY;
    const origFrom = mutableCfg.EMAIL_FROM;

    try {
      mutableCfg.NODE_ENV = 'production';
      mutableCfg.RESEND_API_KEY = undefined;
      mutableCfg.BREVO_API_KEY = undefined;

      await expect(sendOtpEmail({ to: 'u@example.com', code: '123456', expiresInMinutes: 10 })).rejects.toMatchObject({
        name: 'EmailDeliveryError',
        statusCode: 503,
        code: 'EMAIL_SERVICE_NOT_CONFIGURED',
      });

      mutableCfg.BREVO_API_KEY = 'xkeysib-test';
      mutableCfg.EMAIL_FROM = 'RandomVibz <noreply@randomvibz.com>';
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({ messageId: 'brevo-1' }),
      } as Response);

      const brevoRes = await sendOtpEmail({ to: 'u@example.com', code: '654321', expiresInMinutes: 10 });
      expect(brevoRes.provider).toBe('brevo');
      expect(fetchSpy).toHaveBeenCalledWith(
        'https://api.brevo.com/v3/smtp/email',
        expect.objectContaining({ method: 'POST' })
      );

      mutableCfg.RESEND_API_KEY = 're_test_123';
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: false,
        status: 403,
        text: async () => '{"message":"The randomvibz.com domain is not verified."}',
      } as Response);

      let caught: unknown = null;
      try {
        await sendOtpEmail({ to: 'u@example.com', code: '111222', expiresInMinutes: 10 });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(EmailDeliveryError);
      expect((caught as EmailDeliveryError).code).toBe('EMAIL_PROVIDER_CONFIG_ERROR');
      expect((caught as EmailDeliveryError).statusCode).toBe(502);
    } finally {
      mutableCfg.RESEND_API_KEY = origResend;
      mutableCfg.BREVO_API_KEY = origBrevo;
      mutableCfg.EMAIL_FROM = origFrom;
    }
  });
});
