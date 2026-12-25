// Random Vibz Backend - Configuration
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3001),
  HOST: z.string().default('0.0.0.0'),

  // Database (Pooled URL + optional direct/non-pooled URL for Neon / Supabase migrations)
  DATABASE_URL: z.string().url(),
  DIRECT_URL: z.string().url().optional(),

  // Redis
  REDIS_URL: z.string().url().default('redis://localhost:6379'),

  // JWT
  JWT_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRY: z.string().default('15m'),
  JWT_REFRESH_EXPIRY: z.string().default('7d'),

  // Google OAuth
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),

  // Payment Gateways (Server-side only — never expose secrets to frontend)
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),

  // Cloudflare Turnstile (human verification for guest & OTP flows)
  CLOUDFLARE_TURNSTILE_SECRET_KEY: z.string().optional(),

  // Email delivery (Resend or Brevo HTTPS API, plus SMTP fallback)
  RESEND_API_KEY: z.string().optional(),
  BREVO_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('RandomVibz <noreply@randomvibz.com>'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),

  // TURN Server (for WebRTC — supports either generic TURN_URLS or Baton getbaton.io)
  TURN_URLS: z.string().optional(),
  TURN_USERNAME: z.string().optional(),
  TURN_CREDENTIAL: z.string().optional(),
  BATON_PROJECT: z.string().optional(),
  BATON_TURN_SECRET: z.string().optional(),
  BATON_RELAY_HOST: z.string().default('global.turn.getbaton.io'),

  // Frontend URL(s) (comma-separated for multi-origin CORS & Checkout redirects)
  FRONTEND_URL: z
    .string()
    .default('http://localhost:5173')
    .refine(
      (val) =>
        val
          .split(',')
          .map((u) => u.trim())
          .filter(Boolean)
          .every((u) => {
            try {
              new URL(u);
              return true;
            } catch {
              return false;
            }
          }),
      'FRONTEND_URL must be one or more comma-separated valid URLs'
    ),

  // Rate limiting
  RATE_LIMIT_MAX: z.coerce.number().default(100),
  RATE_LIMIT_WINDOW: z.string().default('1 minute'),

  // Cookie parent domain for custom subdomains (e.g., ".randomvibz.com")
  COOKIE_DOMAIN: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),

  // Logging
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
});

const testConfig = {
  NODE_ENV: 'test' as const,
  PORT: 3001,
  HOST: '0.0.0.0',
  DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
  DIRECT_URL: 'postgresql://test:test@localhost:5432/test',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 'test-jwt-secret-key-min-32-characters-long',
  JWT_ACCESS_EXPIRY: '15m',
  JWT_REFRESH_EXPIRY: '7d',
  GOOGLE_CLIENT_ID: 'test-client-id',
  GOOGLE_CLIENT_SECRET: 'test-client-secret',
  CLOUDFLARE_TURNSTILE_SECRET_KEY: undefined,
  RESEND_API_KEY: undefined,
  BREVO_API_KEY: undefined,
  EMAIL_FROM: 'RandomVibz <noreply@randomvibz.com>',
  SMTP_HOST: undefined,
  SMTP_PORT: 587,
  SMTP_USER: undefined,
  SMTP_PASS: undefined,
  STRIPE_SECRET_KEY: undefined,
  STRIPE_WEBHOOK_SECRET: undefined,
  RAZORPAY_KEY_ID: undefined,
  RAZORPAY_KEY_SECRET: undefined,
  RAZORPAY_WEBHOOK_SECRET: undefined,
  TURN_URLS: undefined,
  TURN_USERNAME: undefined,
  TURN_CREDENTIAL: undefined,
  BATON_PROJECT: undefined,
  BATON_TURN_SECRET: undefined,
  BATON_RELAY_HOST: 'global.turn.getbaton.io',
  FRONTEND_URL: 'http://localhost:5173',
  RATE_LIMIT_MAX: 100,
  RATE_LIMIT_WINDOW: '1 minute',
  COOKIE_DOMAIN: undefined as string | undefined,
  LOG_LEVEL: 'info' as const,
};

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  if (process.env.NODE_ENV === 'test') {
    console.warn('⚠️ Using default config for tests');
  } else {
    console.error('❌ Invalid environment variables:');
    console.error(parsed.error.flatten().fieldErrors);
    process.exit(1);
  }
}

export const config = parsed.success ? parsed.data : testConfig;

export type Config = typeof config;

export function isTurnConfigured(): boolean {
  return (
    Boolean(config.TURN_URLS?.trim()) ||
    Boolean(config.BATON_PROJECT?.trim() && config.BATON_TURN_SECRET?.trim())
  );
}

export function parseFrontendOrigins(rawFrontendUrl: string): string[] {
  return rawFrontendUrl
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function getAllowedFrontendOrigins(): string[] {
  return parseFrontendOrigins(config.FRONTEND_URL);
}

export function getPrimaryFrontendUrl(): string {
  return getAllowedFrontendOrigins()[0] || 'http://localhost:5173';
}

export function checkOriginAllowed(
  origin: string | undefined,
  allowedOrigins: string[],
  nodeEnv: string
): boolean {
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/+$/, '');
  if (allowedOrigins.includes(normalized)) return true;

  // Allow apex / www / subdomains when configured under randomvibz.*, plus RandomVibz Vercel preview URLs
  // when a *.vercel.app deployment URL is present in FRONTEND_URL.
  try {
    const reqUrl = new URL(normalized);
    if (reqUrl.protocol === 'https:') {
      const configuredHosts = allowedOrigins
        .map((item) => {
          try {
            return new URL(item).hostname.toLowerCase();
          } catch {
            return '';
          }
        })
        .filter(Boolean);

      const reqHost = reqUrl.hostname.toLowerCase();
      if (
        configuredHosts.some((h) => h === 'randomvibz.com' || h.endsWith('.randomvibz.com')) &&
        (reqHost === 'randomvibz.com' || reqHost.endsWith('.randomvibz.com'))
      ) {
        return true;
      }

      if (
        reqHost === 'randomvibz.com' ||
        reqHost === 'www.randomvibz.com' ||
        reqHost === 'randomvibz-ebb8.vercel.app' ||
        reqHost === 'randomvibz-seb6.vercel.app'
      ) {
        return true;
      }

      if (
        configuredHosts.some((h) => h.endsWith('.vercel.app')) &&
        /^randomvibz(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(reqHost)
      ) {
        return true;
      }
    }
  } catch {
    // Fall through cleanly on malformed Origin headers
  }

  if (
    nodeEnv !== 'production' &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized)
  ) {
    return true;
  }
  return false;
}

export function isOriginAllowed(origin: string | undefined): boolean {
  return checkOriginAllowed(origin, getAllowedFrontendOrigins(), config.NODE_ENV);
}

export function isGoogleOAuthConfigured(): boolean {
  const id = config.GOOGLE_CLIENT_ID?.trim() || '';
  return Boolean(id && !id.startsWith('your-') && id !== 'test-client-id' && id.endsWith('.apps.googleusercontent.com'));
}
