// Random Vibz Backend - Plugin Registration
import { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import { PrismaClient } from '@prisma/client';
import { Redis } from 'ioredis';
import { PubSubService } from '../services/pubsub.js';
import { registerZodCompiler } from './zod.js';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
    redis: Redis;
    pubsub: PubSubService;
    getOnlineCount?: () => number;
  }
}

export async function registerPlugins(app: FastifyInstance) {
  // Zod validation & error formatting
  registerZodCompiler(app);

  // CORS (supports comma-separated FRONTEND_URL origins + localhost in non-production)
  const allowedOrigins = config.FRONTEND_URL.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) {
        cb(null, true);
        return;
      }
      if (allowedOrigins.includes(origin)) {
        cb(null, true);
        return;
      }
      if (
        config.NODE_ENV !== 'production' &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
      ) {
        cb(null, true);
        return;
      }
      cb(new Error('Origin not allowed by CORS'), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'x-timezone', 'x-dev-country'],
  });

  // Cookies
  await app.register(cookie, {
    secret: config.JWT_SECRET,
    hook: 'onRequest',
    parseOptions: {
      httpOnly: true,
      secure: config.NODE_ENV === 'production',
      sameSite: 'lax',
    },
  });

  // Rate limiting
  await app.register(rateLimit, {
    max: config.RATE_LIMIT_MAX,
    timeWindow: config.RATE_LIMIT_WINDOW,
    hook: 'onRequest',
    keyGenerator: (req) => req.ip,
    errorResponseBuilder: (req, context) => ({
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: `Rate limit exceeded. Try again in ${Math.ceil(context.ttl / 1000)} seconds.`,
      },
    }),
  });

  // WebSocket support
  await app.register(websocket);

  // Prisma Client
  const prisma = new PrismaClient({
    log: config.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });

  app.decorate('prisma', prisma);

  // Graceful shutdown for Prisma
  app.addHook('onClose', async () => {
    await prisma.$disconnect();
  });

  // Redis Client
  const redis = new Redis(config.REDIS_URL, {
    maxRetriesPerRequest: 3,
    retryStrategy: (times) => {
      if (times > 3) return null; // Stop retrying
      return Math.min(times * 200, 2000);
    },
    lazyConnect: true,
  });

  redis.on('error', (err) => logger.error(err, 'Redis connection error'));
  redis.on('connect', () => logger.info('Redis connected'));

  await redis.connect();
  app.decorate('redis', redis);

  app.addHook('onClose', async () => {
    await redis.quit();
  });

  // PubSub Service
  const pubsub = new PubSubService(config.REDIS_URL);
  await pubsub.connect();
  app.decorate('pubsub', pubsub);

  app.addHook('onClose', async () => {
    await pubsub.disconnect();
  });

  // Request logging
  app.addHook('onRequest', async (request) => {
    request.log.info({ method: request.method, url: request.url }, 'Incoming request');
  });

  app.addHook('onResponse', async (request, reply) => {
    request.log.info({ statusCode: reply.statusCode }, 'Request completed');
  });

  logger.info('✅ Plugins registered');
}