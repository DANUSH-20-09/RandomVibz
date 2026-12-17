import crypto from 'crypto';
import { describe, it, expect } from 'vitest';
import { isAtLeast18 } from '../../utils/age.js';
import { verifyRazorpaySignature } from '../payment.service.js';
import { computeCheckoutPricingForCountry, resolveGeoFromRequest } from '../geo.service.js';

describe('Age Verification & Payment Signature Verification', () => {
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

  it('locks membership pricing server-side by IP country (IN -> ₹200 INR, foreign -> $9.99 USD)', () => {
    const inPricing = computeCheckoutPricingForCountry('IN', 30);
    expect(inPricing.currency).toBe('INR');
    expect(inPricing.amountSmallestUnit).toBe(20000);
    expect(inPricing.displayPrice).toBe('₹200');
    expect(inPricing.primaryProvider).toBe('RAZORPAY');

    const usPricing = computeCheckoutPricingForCountry('US', 30);
    expect(usPricing.currency).toBe('USD');
    expect(usPricing.amountSmallestUnit).toBe(999);
    expect(usPricing.displayPrice).toBe('$9.99');
    expect(usPricing.primaryProvider).toBe('STRIPE');

    const ukPricing = computeCheckoutPricingForCountry('GB', 30);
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
});
