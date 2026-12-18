// Random Vibz Backend - Plugin Registration
import { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { config, isOriginAllowed } from '../config.js';
import { logger } from '../utils/logger.js';
import { createRedisClient } from '../utils/redis.js';
import { getCookiePolicy } from '../services/auth-tokens.js';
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
  await app.register(cors, {
    origin: (origin, cb) => {
      if (isOriginAllowed(origin)) {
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
    parseOptions: getCookiePolicy(),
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

  // Redis Client (supports local redis:// and Upstash TLS rediss://)
  const redis = createRedisClient(config.REDIS_URL, 'primary');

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