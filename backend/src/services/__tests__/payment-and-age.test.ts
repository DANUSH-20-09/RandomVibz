import crypto from 'crypto';
import { describe, it, expect } from 'vitest';
import { isAtLeast18 } from '../../utils/age.js';
import { verifyRazorpaySignature } from '../payment.service.js';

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
});
