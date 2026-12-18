import crypto from 'crypto';
import { describe, it, expect, vi } from 'vitest';
import { isAtLeast18 } from '../../utils/age.js';
import { verifyRazorpaySignature } from '../payment.service.js';
import {
  computeCheckoutPricingForCountry,
  computeAllDurationsForCountry,
  resolveGeoFromRequest,
} from '../geo.service.js';
import { hashPassword, verifyPassword } from '../password.js';
import { sanitizeChatText, evaluateReportThreshold } from '../moderation.js';

describe('Age Verification, Auth Hashing, Moderation & IP Pricing Verification', () => {
  it('enforces exact 18+ birthday boundary in UTC', () => {
    const ref = new Date('2026-12-17T00:00:00.000Z');
    expect(isAtLeast18(new Date('2008-12-17T00:00:00.000Z'), ref)).toBe(true);
    expect(isAtLeast18(new Date('2008-12-18T00:00:00.000Z'), ref)).toBe(false);
    expect(isAtLeast18(new Date('2028-01-01T00:00:00.000Z'), ref)).toBe(false);
  });

  it('accepts valid Razorpay HMAC-SHA256 signatures and rejects tampered ones', () => {
    const secret = 'rzp_test_secret_123456';
    const orderId = 'order_abc';
    const paymentId = 'pay_xyz';
    const validSig = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    expect(verifyRazorpaySignature(orderId, paymentId, validSig, secret)).toBe(true);
    expect(verifyRazorpaySignature(orderId, paymentId, '0'.repeat(validSig.length), secret)).toBe(false);
    expect(verifyRazorpaySignature(orderId, 'tampered_pay', validSig, secret)).toBe(false);
  });

  it('hashes and verifies email account passwords with salted scrypt', async () => {
    const hashed = await hashPassword('RandomVibz!2026');
    expect(hashed.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('RandomVibz!2026', hashed)).toBe(true);
    expect(await verifyPassword('WrongPassword', hashed)).toBe(false);
  });

  it('locks membership pricing server-side by IP country & pass duration (1H/24H/1W/1M/1Y)', () => {
    const in1M = computeCheckoutPricingForCountry('IN', '1M');
    expect(in1M.currency).toBe('INR');
    expect(in1M.amountSmallestUnit).toBe(20000);
    expect(in1M.displayPrice).toBe('₹200');
    expect(in1M.primaryProvider).toBe('RAZORPAY');

    const inDurations = computeAllDurationsForCountry('IN');
    expect(inDurations['1H'].amountSmallestUnit).toBe(2900);
    expect(inDurations['24H'].amountSmallestUnit).toBe(7900);
    expect(inDurations['1W'].amountSmallestUnit).toBe(12900);
    expect(inDurations['1M'].amountSmallestUnit).toBe(20000);
    expect(inDurations['1Y'].amountSmallestUnit).toBe(149900);

    const usDurations = computeAllDurationsForCountry('US');
    expect(usDurations['1H'].amountSmallestUnit).toBe(199);
    expect(usDurations['24H'].amountSmallestUnit).toBe(399);
    expect(usDurations['1W'].amountSmallestUnit).toBe(599);
    expect(usDurations['1M'].amountSmallestUnit).toBe(999);
    expect(usDurations['1Y'].amountSmallestUnit).toBe(5999);
    expect(usDurations['1M'].primaryProvider).toBe('STRIPE');

    const ukPricing = computeCheckoutPricingForCountry('GB', '1M');
    expect(ukPricing.currency).toBe('USD');
    expect(ukPricing.amountSmallestUnit).toBe(999);
    expect(ukPricing.localCurrencyCode).toBe('GBP');
  });

  it('resolves GeoIP safely from trusted proxy headers and localhost timezone fallback', async () => {
    const inGeo = await resolveGeoFromRequest({
      ip: '127.0.0.1',
      headers: {},
      query: { tz: 'Asia/Kolkata' },
    } as never);
    expect(inGeo.countryCode).toBe('IN');
    expect(inGeo.isIndia).toBe(true);
    expect(inGeo.pricing.amountSmallestUnit).toBe(20000);

    const gbGeo = await resolveGeoFromRequest({
      ip: '203.0.113.10',
      headers: { 'cf-ipcountry': 'GB' },
      query: {},
    } as never);
    expect(gbGeo.countryCode).toBe('GB');
    expect(gbGeo.isIndia).toBe(false);
    expect(gbGeo.currency).toBe('GBP');
    expect(gbGeo.pricing.amountSmallestUnit).toBe(999);
  });

  it('sanitizes control characters while keeping Telugu text, emojis, and line breaks', () => {
    const raw = '  నమస్తే\u0000\u0007 world 👋\nline2\u001F  ';
    expect(sanitizeChatText(raw)).toBe('నమస్తే world 👋\nline2');
  });

  it('auto-suspends a user once 3 distinct reporters file reports in 24h', async () => {
    const updateMock = vi.fn().mockResolvedValue({ id: 'bad-user', isSuspended: true });
    const logMock = vi.fn().mockResolvedValue({});
    const fakePrismaBelow = {
      report: {
        findMany: vi.fn().mockResolvedValue([
          { reporterId: 'r1' },
          { reporterId: 'r1' },
          { reporterId: 'r2' },
        ]),
      },
      user: { update: updateMock },
      systemLog: { create: logMock },
    } as never;

    const belowRes = await evaluateReportThreshold(fakePrismaBelow, 'bad-user');
    expect(belowRes.autoSuspended).toBe(false);
    expect(belowRes.uniqueReporters).toBe(2);
    expect(updateMock).not.toHaveBeenCalled();

    const fakePrismaAbove = {
      report: {
        findMany: vi.fn().mockResolvedValue([
          { reporterId: 'r1' },
          { reporterId: 'r2' },
          { reporterId: 'r3' },
        ]),
      },
      user: { update: updateMock },
      systemLog: { create: logMock },
    } as never;

    const aboveRes = await evaluateReportThreshold(fakePrismaAbove, 'bad-user');
    expect(aboveRes.autoSuspended).toBe(true);
    expect(aboveRes.uniqueReporters).toBe(3);
    expect(updateMock).toHaveBeenCalledWith({
      where: { id: 'bad-user' },
      data: expect.objectContaining({
        isSuspended: true,
        suspendedReason: 'AUTO_MODERATION_COOLDOWN',
      }),
    });
  });
});
