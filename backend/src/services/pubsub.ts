// Random Vibz Backend - Redis Pub/Sub Service
import type { Redis } from 'ioredis';
import { logger } from '../utils/logger.js';
import { createRedisClient } from '../utils/redis.js';

export interface PubSubMessage {
  type: string;
  payload: unknown;
  timestamp: string;
}

export class PubSubService {
  private publisher: Redis;
  private subscriber: Redis;
  private handlers: Map<string, Set<(payload: unknown) => void>> = new Map();

  constructor(redisUrl: string) {
    this.publisher = createRedisClient(redisUrl, 'pubsub-publisher');
    this.subscriber = createRedisClient(redisUrl, 'pubsub-subscriber', { isSubscriber: true });

    this.subscriber.on('message', (channel: string, message: string) => {
      try {
        const parsed: PubSubMessage = JSON.parse(message);
        const handlers = this.handlers.get(channel);
        if (handlers) {
          handlers.forEach(handler => {
            try {
              handler(parsed.payload);
            } catch (err) {
              logger.error({ err, channel }, 'Error in PubSub handler');
            }
          });
        }
      } catch (err) {
        logger.error({ err, channel, message }, 'Failed to parse PubSub message');
      }
    });

    this.subscriber.on('error', (err) => logger.error(err, 'Redis subscriber error'));
    this.publisher.on('error', (err) => logger.error(err, 'Redis publisher error'));
  }

  async connect(): Promise<void> {
    await Promise.all([
      this.publisher.connect(),
      this.subscriber.connect(),
    ]);
    logger.info('✅ PubSub service connected');
  }

  async disconnect(): Promise<void> {
    await Promise.all([
      this.publisher.quit(),
      this.subscriber.quit(),
    ]);
    logger.info('PubSub service disconnected');
  }

  async publish(channel: string, payload: unknown): Promise<void> {
    const message: PubSubMessage = {
      type: channel,
      payload,
      timestamp: new Date().toISOString(),
    };
    await this.publisher.publish(channel, JSON.stringify(message));
  }

  async subscribe(channel: string, handler: (payload: unknown) => void): Promise<void> {
    if (!this.handlers.has(channel)) {
      this.handlers.set(channel, new Set());
      await this.subscriber.subscribe(channel);
    }
    this.handlers.get(channel)!.add(handler);
    logger.debug({ channel }, 'Subscribed to channel');
  }

  async unsubscribe(channel: string, handler: (payload: unknown) => void): Promise<void> {
    const handlers = this.handlers.get(channel);
    if (handlers) {
      handlers.delete(handler);
      if (handlers.size === 0) {
        this.handlers.delete(channel);
        await this.subscriber.unsubscribe(channel);
      }
    }
  }
}

// Channel names
export const PUBSUB_CHANNELS = {
  TEXT_MESSAGE: 'text:message',
  VIDEO_SIGNAL: 'video:signal',
  SESSION_END: 'session:end',
  USER_STATUS: 'user:status',
  MATCH_FOUND: 'match:found',
  PARTNER_DISCONNECTED: 'partner:disconnected',
  TYPING: 'chat:typing',
} as const;