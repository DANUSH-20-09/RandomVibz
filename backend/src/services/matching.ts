// Random Vibz Backend - Matching Engine Service
import { Redis } from 'ioredis';
import { PrismaClient, UserStatus, SessionStatus } from '@prisma/client';
import { MatchPreferences, UserProfile } from '@randomvibz/shared';
import { logger } from '../utils/logger.js';

interface MatchResult {
  partnerId: string;
  partnerProfile: UserProfile;
  sessionId: string;
}

interface QueueEntry {
  userId: string;
  preferences: MatchPreferences;
  timestamp: number;
  isVideo: boolean;
}

export class MatchingService {
  private redis: Redis;
  private prisma: PrismaClient;

  // Queue key patterns
  private static TEXT_QUEUE_PREFIX = 'queue:text';
  private static VIDEO_QUEUE_PREFIX = 'queue:video';
  private static USER_ACTIVE_PREFIX = 'user:active';
  private static USER_BLOCKED_PREFIX = 'user:blocked';

  pubsub: any; // Will be set by WebSocket handler

  constructor(redis: Redis, prisma: PrismaClient) {
    this.redis = redis;
    this.prisma = prisma;
  }

  // Distributed lock for matching
  private async acquireMatchLock(userId: string): Promise<boolean> {
    const lockKey = `lock:match:${userId}`;
    const acquired = await this.redis.set(lockKey, '1', 'PX', 5000, 'NX');
    return acquired === 'OK';
  }

  private async releaseMatchLock(userId: string): Promise<void> {
    const lockKey = `lock:match:${userId}`;
    await this.redis.del(lockKey);
  }

  /**
   * Add user to matching queue
   */
  async joinQueue(
    userId: string,
    preferences: MatchPreferences,
    isVideo: boolean
  ): Promise<void> {
    const queueType = isVideo ? 'video' : 'text';
    const queueKey = this.buildQueueKey(queueType, preferences);
    const activeKey = `${MatchingService.USER_ACTIVE_PREFIX}:${userId}`;

    // Check if user already has active session
    const existingSession = await this.redis.get(activeKey);
    if (existingSession && existingSession !== 'none') {
      throw new Error('USER_ALREADY_IN_SESSION');
    }

    // Mark user as in queue
    await this.redis.set(activeKey, 'queued', 'EX', 300); // 5 min TTL

    // Add to sorted set queue (score = timestamp for FIFO)
    const entry: QueueEntry = { userId, preferences, timestamp: Date.now(), isVideo };
    await this.redis.zadd(queueKey, Date.now(), JSON.stringify(entry));

    logger.info({ userId, queueType, preferences }, 'User joined queue');
  }

  /**
   * Remove user from all queues
   */
  async leaveQueue(userId: string): Promise<void> {
    const activeKey = `${MatchingService.USER_ACTIVE_PREFIX}:${userId}`;
    await this.redis.del(activeKey);

    // Remove from all possible queue keys (scan and remove)
    const patterns = [
      `${MatchingService.TEXT_QUEUE_PREFIX}:*`,
      `${MatchingService.VIDEO_QUEUE_PREFIX}:*`,
    ];

    for (const pattern of patterns) {
      const keys = await this.redis.keys(pattern);
      for (const key of keys) {
        const entries = await this.redis.zrange(key, 0, -1);
        for (const entry of entries) {
          try {
            const parsed = JSON.parse(entry) as QueueEntry;
            if (parsed.userId === userId) {
              await this.redis.zrem(key, entry);
            }
          } catch {
            // Ignore parse errors
          }
        }
      }
    }

    logger.info({ userId }, 'User left all queues');
  }

  /**
   * Find a match for the user with distributed locking
   */
  async findMatch(
    userId: string,
    preferences: MatchPreferences,
    isVideo: boolean
  ): Promise<MatchResult | null> {
    const queueType = isVideo ? 'video' : 'text';

    // Acquire distributed lock for this user
    const lockAcquired = await this.acquireMatchLock(userId);
    if (!lockAcquired) {
      logger.warn({ userId }, 'Could not acquire match lock, user may already be matching');
      return null;
    }

    try {
      // Get blocked users
      const blockedKey = `${MatchingService.USER_BLOCKED_PREFIX}:${userId}`;
      const blockedUsers = await this.redis.smembers(blockedKey);
      const blockedSet = new Set(blockedUsers);

      // Build preference priorities (most specific first)
      const priorities = this.buildPreferencePriorities(preferences);

      for (const pref of priorities) {
        const queueKey = this.buildQueueKey(queueType, pref);
        const match = await this.findCandidateInQueue(queueKey, userId, blockedSet);

        if (match) {
          // Create session in database
          const session = await this.createSession(userId, match.partnerId, isVideo);

          // Update active status for both users
          const activeKey1 = `${MatchingService.USER_ACTIVE_PREFIX}:${userId}`;
          const activeKey2 = `${MatchingService.USER_ACTIVE_PREFIX}:${match.partnerId}`;
          await Promise.all([
            this.redis.set(activeKey1, session.id, 'EX', 86400), // 24 hours
            this.redis.set(activeKey2, session.id, 'EX', 86400),
          ]);

          // Update user status in database
          const status = isVideo ? UserStatus.IN_VIDEO_CHAT : UserStatus.IN_TEXT_CHAT;
          await this.prisma.user.updateMany({
            where: { id: { in: [userId, match.partnerId] } },
            data: { status },
          });

          logger.info({ userId, partnerId: match.partnerId, sessionId: session.id, isVideo }, 'Match found');
          return { ...match, sessionId: session.id };
        }
      }

      return null; // No match found
    } finally {
      await this.releaseMatchLock(userId);
    }
  }

  /**
   * Find candidate in a specific queue key
   */
  private async findCandidateInQueue(
    queueKey: string,
    userId: string,
    blockedSet: Set<string>
  ): Promise<{ partnerId: string; partnerProfile: UserProfile } | null> {
    // Get all candidates from queue (sorted by timestamp - FIFO)
    const candidates = await this.redis.zrange(queueKey, 0, -1);

    for (const candidateStr of candidates) {
      try {
        const candidate = JSON.parse(candidateStr) as QueueEntry;

        // Skip self
        if (candidate.userId === userId) continue;

        // Skip blocked users
        if (blockedSet.has(candidate.userId)) continue;

        // Check if candidate is still available
        const activeKey = `${MatchingService.USER_ACTIVE_PREFIX}:${candidate.userId}`;
        const candidateStatus = await this.redis.get(activeKey);

        if (candidateStatus === 'queued') {
          // Remove from queue atomically
          const removed = await this.redis.zrem(queueKey, candidateStr);
          if (removed === 0) continue; // Already taken by another match

          // Get partner profile
          const partner = await this.prisma.user.findUnique({
            where: { id: candidate.userId },
            select: { id: true, username: true, avatarUrl: true, country: true, language: true, isActive: true, isSuspended: true },
          });

          if (!partner || !partner.isActive || partner.isSuspended) continue;

          return {
            partnerId: candidate.userId,
            partnerProfile: {
              id: partner.id,
              username: partner.username,
              avatarUrl: partner.avatarUrl,
              country: partner.country,
              language: partner.language,
              status: UserStatus.ONLINE,
            },
          };
        }
      } catch (err) {
        logger.warn({ err, candidateStr }, 'Failed to parse queue entry');
      }
    }

    return null;
  }

  /**
   * Build queue key from preferences
   */
  private buildQueueKey(queueType: 'text' | 'video', prefs: MatchPreferences): string {
    const country = prefs.country || '*';
    const language = prefs.language || '*';
    const prefix = queueType === 'text' ? MatchingService.TEXT_QUEUE_PREFIX : MatchingService.VIDEO_QUEUE_PREFIX;
    return `${prefix}:${country}:${language}`;
  }

  /**
   * Build preference priorities (most specific first)
   */
  private buildPreferencePriorities(prefs: MatchPreferences): MatchPreferences[] {
    return [
      { country: prefs.country, language: prefs.language },
      { country: prefs.country, language: undefined },
      { country: undefined, language: prefs.language },
      { country: undefined, language: undefined },
    ];
  }

  /**
   * Create session in database
   */
  private async createSession(userId1: string, userId2: string, isVideo: boolean) {
    if (isVideo) {
      return this.prisma.videoSession.create({
        data: {
          user1Id: userId1,
          user2Id: userId2,
          status: SessionStatus.CONNECTING,
        },
      });
    } else {
      return this.prisma.textSession.create({
        data: {
          user1Id: userId1,
          user2Id: userId2,
          status: SessionStatus.ACTIVE,
        },
      });
    }
  }

  /**
   * End session and update statuses
   */
  async endSession(sessionId: string, isVideo: boolean, userId: string): Promise<void> {
    const partnerId = await this.getPartnerId(sessionId, isVideo, userId);

    // Update session in database
    if (isVideo) {
      await this.prisma.videoSession.update({
        where: { id: sessionId },
        data: {
          status: SessionStatus.ENDED,
          endedAt: new Date(),
        },
      });
    } else {
      await this.prisma.textSession.update({
        where: { id: sessionId },
        data: {
          status: SessionStatus.ENDED,
          endedAt: new Date(),
        },
      });
    }

    // Clear active status for both users
    const activeKey1 = `${MatchingService.USER_ACTIVE_PREFIX}:${userId}`;
    await this.redis.set(activeKey1, 'none', 'EX', 86400);

    if (partnerId) {
      const activeKey2 = `${MatchingService.USER_ACTIVE_PREFIX}:${partnerId}`;
      await this.redis.set(activeKey2, 'none', 'EX', 86400);

      // Update user status back to ONLINE
      await this.prisma.user.updateMany({
        where: { id: { in: [userId, partnerId] } },
        data: { status: UserStatus.ONLINE },
      });
    } else {
      // Update only this user's status
      await this.prisma.user.update({
        where: { id: userId },
        data: { status: UserStatus.ONLINE },
      });
    }

    logger.info({ sessionId, userId, partnerId, isVideo }, 'Session ended');
  }

  /**
   * Get partner ID from session
   */
  private async getPartnerId(sessionId: string, isVideo: boolean, userId: string): Promise<string | null> {
    if (isVideo) {
      const session = await this.prisma.videoSession.findUnique({
        where: { id: sessionId },
        select: { user1Id: true, user2Id: true },
      });
      if (!session) return null;
      return session.user1Id === userId ? session.user2Id : session.user1Id;
    } else {
      const session = await this.prisma.textSession.findUnique({
        where: { id: sessionId },
        select: { user1Id: true, user2Id: true },
      });
      if (!session) return null;
      return session.user1Id === userId ? session.user2Id : session.user1Id;
    }
  }

  /**
   * Add user to blocked set
   */
  async blockUser(blockerId: string, blockedId: string): Promise<void> {
    const blockedKey = `${MatchingService.USER_BLOCKED_PREFIX}:${blockerId}`;
    await this.redis.sadd(blockedKey, blockedId);

    // If they're currently matched, end the session
    const activeKey1 = `${MatchingService.USER_ACTIVE_PREFIX}:${blockerId}`;
    const activeKey2 = `${MatchingService.USER_ACTIVE_PREFIX}:${blockedId}`;
    const sessionId1 = await this.redis.get(activeKey1);
    const sessionId2 = await this.redis.get(activeKey2);

    if (sessionId1 && sessionId1 === sessionId2 && sessionId1 !== 'none' && sessionId1 !== 'queued') {
      // They're in a session together - end it
      await this.endSession(sessionId1, false, blockerId); // Need to determine video/text
    }
  }

  /**
   * Remove user from blocked set
   */
  async unblockUser(blockerId: string, blockedId: string): Promise<void> {
    const blockedKey = `${MatchingService.USER_BLOCKED_PREFIX}:${blockerId}`;
    await this.redis.srem(blockedKey, blockedId);
  }

  /**
   * Check if user is in queue
   */
  async isInQueue(userId: string): Promise<boolean> {
    const activeKey = `${MatchingService.USER_ACTIVE_PREFIX}:${userId}`;
    const status = await this.redis.get(activeKey);
    return status === 'queued';
  }

  /**
   * Get queue stats for monitoring
   */
  async getQueueStats(): Promise<Record<string, number>> {
    const patterns = [
      `${MatchingService.TEXT_QUEUE_PREFIX}:*`,
      `${MatchingService.VIDEO_QUEUE_PREFIX}:*`,
    ];

    const stats: Record<string, number> = {};

    for (const pattern of patterns) {
      const keys = await this.redis.keys(pattern);
      for (const key of keys) {
        const count = await this.redis.zcard(key);
        if (count > 0) {
          stats[key] = count;
        }
      }
    }

    return stats;
  }
}