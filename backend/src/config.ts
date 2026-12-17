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

  // Cloud Storage
  GCS_BUCKET: z.string().optional(),
  GCS_PROJECT_ID: z.string().optional(),

  // TURN Server (for WebRTC)
  TURN_URLS: z.string().optional(), // comma-separated
  TURN_USERNAME: z.string().optional(),
  TURN_CREDENTIAL: z.string().optional(),

  // Frontend URL (for CORS)
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),

  // Rate limiting
  RATE_LIMIT_MAX: z.coerce.number().default(100),
  RATE_LIMIT_WINDOW: z.string().default('1 minute'),

  // Logging
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
});

// Provide default config for test environment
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
  GCS_BUCKET: undefined,
  GCS_PROJECT_ID: undefined,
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