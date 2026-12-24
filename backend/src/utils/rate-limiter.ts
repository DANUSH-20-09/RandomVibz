// Random Vibz Backend - Redis-Backed Rate Limiter with In-Memory Fallback
import type { Redis } from 'ioredis';

interface MemoryBucket {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, MemoryBucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Increments a fixed-window rate limit counter in Redis, falling back cleanly
 * to process-local memory when Redis is unavailable or in unit tests.
 */
export async function consumeRateLimit(params: {
  redis?: Redis | null;
  key: string;
  max: number;
  windowSeconds: number;
}): Promise<RateLimitResult> {
  const { redis, key, max, windowSeconds } = params;
  const fullKey = `rl:${key}`;

  if (redis && typeof redis.incr === 'function') {
    try {
      const count = await redis.incr(fullKey);
      if (count === 1) {
        await redis.expire(fullKey, windowSeconds);
      }
      if (count > max) {
        const ttl = typeof redis.ttl === 'function' ? await redis.ttl(fullKey) : windowSeconds;
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: ttl > 0 ? ttl : windowSeconds,
        };
      }
      return {
        allowed: true,
        remaining: Math.max(0, max - count),
        retryAfterSeconds: 0,
      };
    } catch {
      // Fall through gracefully to local memory fallback
    }
  }

  const now = Date.now();
  const existing = memoryBuckets.get(fullKey);
  if (!existing || existing.resetAt <= now) {
    memoryBuckets.set(fullKey, { count: 1, resetAt: now + windowSeconds * 1000 });
    return {
      allowed: true,
      remaining: Math.max(0, max - 1),
      retryAfterSeconds: 0,
    };
  }

  existing.count += 1;
  if (existing.count > max) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, max - existing.count),
    retryAfterSeconds: 0,
  };
}
