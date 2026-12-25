// Random Vibz Backend - Cloudflare Turnstile Verification Service
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const CLOUDFLARE_DUMMY_PASS_SECRET = '1x0000000000000000000000000000000AA';
const CLOUDFLARE_DUMMY_FAIL_SECRET = '2x0000000000000000000000000000000AA';

export interface TurnstileVerificationResult {
  success: boolean;
  skippedDev?: boolean;
  code?: 'TURNSTILE_REQUIRED' | 'TURNSTILE_FAILED' | 'TURNSTILE_NOT_CONFIGURED';
  message?: string;
}

/**
 * Verifies a Cloudflare Turnstile token server-side against Cloudflare's siteverify endpoint.
 * Cleanly skips verification only when running outside production with no secret key configured.
 */
export async function verifyTurnstileToken(params: {
  token?: string;
  remoteIp?: string;
}): Promise<TurnstileVerificationResult> {
  const secretKey = config.CLOUDFLARE_TURNSTILE_SECRET_KEY?.trim();
  const isProd = config.NODE_ENV === 'production';

  if (!secretKey) {
    if (!isProd) {
      return { success: true, skippedDev: true };
    }
    return {
      success: false,
      code: 'TURNSTILE_NOT_CONFIGURED',
      message: 'Cloudflare Turnstile verification is not configured on the server.',
    };
  }

  const token = params.token?.trim();
  if (!token) {
    return {
      success: false,
      code: 'TURNSTILE_REQUIRED',
      message: 'Please complete the human verification check to continue.',
    };
  }

  // Official Cloudflare test keys in non-production environments work offline cleanly too
  if (!isProd) {
    if (secretKey === CLOUDFLARE_DUMMY_FAIL_SECRET) {
      return {
        success: false,
        code: 'TURNSTILE_FAILED',
        message: 'Human verification failed. Please retry the check.',
      };
    }
    if (secretKey === CLOUDFLARE_DUMMY_PASS_SECRET && token === 'XXXX.DUMMY.TOKEN.XXXX') {
      return { success: true };
    }
  }

  try {
    const form = new URLSearchParams({
      secret: secretKey,
      response: token,
    });
    const ip = params.remoteIp?.trim();
    if (ip && ip !== '127.0.0.1' && ip !== '::1' && !ip.startsWith('::ffff:127.')) {
      form.set('remoteip', ip);
    }

    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(4500),
    });

    if (!res.ok) {
      logger.warn({ status: res.status }, 'Cloudflare Turnstile siteverify HTTP error');
      return {
        success: false,
        code: 'TURNSTILE_FAILED',
        message: 'Human verification service returned an error. Please try again.',
      };
    }

    const payload = (await res.json()) as {
      success?: boolean;
      'error-codes'?: string[];
    };

    if (!payload.success) {
      logger.warn({ errorCodes: payload['error-codes'] }, 'Turnstile verification rejected');
      return {
        success: false,
        code: 'TURNSTILE_FAILED',
        message: 'Turnstile verification expired — please check the box again.',
      };
    }

    return { success: true };
  } catch (err) {
    logger.error({ err }, 'Cloudflare Turnstile verification request failed');
    return {
      success: false,
      code: 'TURNSTILE_FAILED',
      message: 'Could not reach human verification service. Please retry.',
    };
  }
}
