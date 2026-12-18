// Random Vibz Backend - Shared Upstash / Redis Client Factory
import { Redis, type RedisOptions } from 'ioredis';
import { logger } from './logger.js';

export function buildRedisOptions(
  redisUrl: string,
  options: { isSubscriber?: boolean } = {}
): RedisOptions {
  const isTls = redisUrl.trim().toLowerCase().startsWith('rediss://');

  return {
    maxRetriesPerRequest: options.isSubscriber ? null : 3,
    enableReadyCheck: !options.isSubscriber,
    keepAlive: 10_000,
    connectTimeout: 10_000,
    lazyConnect: true,
    ...(isTls ? { tls: {} } : {}),
    retryStrategy: (times: number) => {
      if (!options.isSubscriber && times > 5) return null;
      return Math.min(times * 250, 3000);
    },
  };
}

export function createRedisClient(
  redisUrl: string,
  clientLabel: string,
  options: { isSubscriber?: boolean } = {}
): Redis {
  const client = new Redis(redisUrl, buildRedisOptions(redisUrl, options));

  client.on('error', (err) => {
    logger.error({ err, client: clientLabel }, 'Redis connection error');
  });
  client.on('connect', () => {
    logger.info(
      { client: clientLabel, tls: redisUrl.trim().toLowerCase().startsWith('rediss://') },
      'Redis connected'
    );
  });
  client.on('reconnecting', () => {
    logger.warn({ client: clientLabel }, 'Redis reconnecting');
  });

  return client;
}
