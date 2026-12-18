// Random Vibz Backend - Configuration
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('0.0.0.0'),

  // Database
  DATABASE_URL: z.string().url(),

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

  // TURN Server (for WebRTC)
  TURN_URLS: z.string().optional(),
  TURN_USERNAME: z.string().optional(),
  TURN_CREDENTIAL: z.string().optional(),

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

  // Logging
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
});

const testConfig = {
  NODE_ENV: 'test' as const,
  PORT: 3000,
  HOST: '0.0.0.0',
  DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 'test-jwt-secret-key-min-32-characters-long',
  JWT_ACCESS_EXPIRY: '15m',
  JWT_REFRESH_EXPIRY: '7d',
  GOOGLE_CLIENT_ID: 'test-client-id',
  GOOGLE_CLIENT_SECRET: 'test-client-secret',
  STRIPE_SECRET_KEY: undefined,
  STRIPE_WEBHOOK_SECRET: undefined,
  RAZORPAY_KEY_ID: undefined,
  RAZORPAY_KEY_SECRET: undefined,
  RAZORPAY_WEBHOOK_SECRET: undefined,
  TURN_URLS: undefined,
  TURN_USERNAME: undefined,
  TURN_CREDENTIAL: undefined,
  FRONTEND_URL: 'http://localhost:5173',
  RATE_LIMIT_MAX: 100,
  RATE_LIMIT_WINDOW: '1 minute',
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

export function isGoogleOAuthConfigured(): boolean {
  const id = config.GOOGLE_CLIENT_ID?.trim() || '';
  return Boolean(id && !id.startsWith('your-') && id !== 'test-client-id' && id.endsWith('.apps.googleusercontent.com'));
}
