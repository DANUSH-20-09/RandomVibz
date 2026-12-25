// Random Vibz Backend - Atomic Mode-Separated Random Matching Engine
import { Redis } from 'ioredis';
import {
  PrismaClient,
  UserStatus,
  SessionStatus,
  MembershipStatus,
  GenderOption,
} from '@prisma/client';
import { MatchPreferences, UserProfile, type ClientVisionState } from '@randomvibz/shared';
import { isUserTempBanned, sanitizeVibeTag } from './moderation.js';
import { countryCodeToFlag, getCountryName } from './geo.service.js';
import { logger } from '../utils/logger.js';

export interface PublicMatchPartner extends UserProfile {
  displayName?: string | null;
  countryName?: string | null;
  flag?: string | null;
  premiumBadge?: boolean;
}

export interface MatchResult {
  partnerId: string;
  partnerProfile: PublicMatchPartner;
  callerProfile: PublicMatchPartner;
  sessionId: string;
}

interface QueueEntry {
  userId: string;
  preferences: MatchPreferences;
  vision?: ClientVisionState;
  timestamp: number;
  isVideo: boolean;
}

interface VerifiedUserRow {
  id: string;
  email?: string;
  username: string;
  displayName?: string | null;
  avatarUrl: string | null;
  country: string | null;
  language: string;
  showCountry?: boolean;
  showLanguage?: boolean;
  allowRandomMatch?: boolean;
  isAdult?: boolean;
  onboardingCompleted?: boolean;
  gender?: GenderOption;
  genderConsentAt?: Date | null;
  isPlus?: boolean;
  plusExpiresAt?: Date | null;
  isActive: boolean;
  isSuspended: boolean;
  membership?: {
    status: MembershipStatus;
    currentPeriodEnd: Date;
  } | null;
}

export class MatchingService {
  private redis: Redis;
  private prisma: PrismaClient;

  private static readonly TEXT_QUEUE_POOL = 'queue:text:pool';
  private static readonly VIDEO_QUEUE_POOL = 'queue:video:pool';
  private static readonly QUEUE_META_PREFIX = 'queue:meta';
  private static readonly USER_ACTIVE_PREFIX = 'user:active';
  private static readonly USER_BLOCKED_PREFIX = 'user:blocked';
  private static readonly USER_BLOCKED_BY_PREFIX = 'user:blocked_by';
  private static readonly USER_LAST_PARTNER_PREFIX = 'user:last_partner';
  private static readonly USER_SKIP_COOLDOWN_PREFIX = 'user:skip_pair';

  private static readonly VIBE_RELAX_MS = 8000;
  private static readonly SKIP_COOLDOWN_SECONDS = 120;
  private static readonly GIRLS_ONLY_MIN_CONFIDENCE = 0.6;

  private static normalizeLanguage(lang?: string): string {
    const trimmed = lang?.trim().toLowerCase();
    return !trimmed || trimmed === 'any' ? 'any' : trimmed;
  }

  constructor(redis: Redis, prisma: PrismaClient) {
    this.redis = redis;
    this.prisma = prisma;
  }

  private static poolKey(isVideo: boolean): string {
    return isVideo ? MatchingService.VIDEO_QUEUE_POOL : MatchingService.TEXT_QUEUE_POOL;
  }

  private async acquireMatchLock(userId: string): Promise<boolean> {
    const acquired = await this.redis.set(`lock:match:${userId}`, '1', 'PX', 5000, 'NX');
    return acquired === 'OK';
  }

  private async releaseMatchLock(userId: string): Promise<void> {
    await this.redis.del(`lock:match:${userId}`);
  }

  /**
   * Checks whether a user row qualifies for verified Plus Girls-Only matching filter.
   * Requires a non-guest account with an active, unexpired Plus membership.
   */
  private async isGirlsOnlyEligible(user: VerifiedUserRow | null): Promise<boolean> {
    if (!user) return false;
    if (user.email?.endsWith('@guest.randomvibz.local')) return false;

    const now = new Date();
    const hasMembershipRecord = Boolean(
      user.membership &&
        user.membership.status === MembershipStatus.ACTIVE &&
        user.membership.currentPeriodEnd >= now
    );
    const hasPlusColumn = Boolean(
      user.isPlus === true && user.plusExpiresAt && user.plusExpiresAt >= now
    );

    if (!hasMembershipRecord && !hasPlusColumn) {
      return false;
    }

    const planConfig = await this.prisma.membershipConfig?.findUnique?.({
      where: { slug: 'randomvibz-plus' },
      select: { girlsOnlyEnabled: true },
    });

    return planConfig ? planConfig.girlsOnlyEnabled : true;
  }

  private static isFemaleVisionEligible(vision?: ClientVisionState | null): boolean {
    if (!vision || !vision.faceVisible) return false;
    return (
      vision.estimatedGender === 'female' &&
      vision.confidence >= MatchingService.GIRLS_ONLY_MIN_CONFIDENCE
    );
  }

  /**
   * Sync user's persistent Postgres block list into fast Redis sets.
   */
  private async syncBlocksToRedis(userId: string): Promise<void> {
    if (!this.prisma.block?.findMany) return;
    try {
      const blocks = await this.prisma.block.findMany({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
        select: { blockerId: true, blockedId: true },
      });

      for (const b of blocks) {
        if (b.blockerId === userId) {
          await this.redis.sadd(`${MatchingService.USER_BLOCKED_PREFIX}:${userId}`, b.blockedId);
        } else {
          await this.redis.sadd(`${MatchingService.USER_BLOCKED_BY_PREFIX}:${userId}`, b.blockerId);
        }
      }
    } catch (err) {
      logger.warn({ err, userId }, 'Unable to sync block records to Redis');
    }
  }

  private toPublicPartner(user: VerifiedUserRow, isPremium: boolean): PublicMatchPartner {
    const visibleCountry = user.showCountry === false ? null : user.country;
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName ?? null,
      avatarUrl: user.avatarUrl,
      country: visibleCountry,
      countryName: visibleCountry ? getCountryName(visibleCountry) : null,
      flag: visibleCountry ? countryCodeToFlag(visibleCountry) : null,
      language: user.showLanguage === false ? 'hidden' : user.language,
      status: UserStatus.ONLINE,
      premiumBadge: isPremium,
    };
  }

  private static skipPairKey(userA: string, userB: string, language?: string): string {
    const [first, second] = userA < userB ? [userA, userB] : [userB, userA];
    const langScope = MatchingService.normalizeLanguage(language);
    return `${MatchingService.USER_SKIP_COOLDOWN_PREFIX}:${langScope}:${first}:${second}`;
  }

  /**
   * Prevents two users who just skipped each other from being rematched instantly in the same language queue.
   */
  async markSkippedPair(userA: string, userB: string, language?: string): Promise<void> {
    if (!userA || !userB || userA === userB) return;
    await this.redis.set(
      MatchingService.skipPairKey(userA, userB, language),
      '1',
      'EX',
      MatchingService.SKIP_COOLDOWN_SECONDS
    );
  }

  /**
   * Add a user to either the Video queue or Text queue (strictly isolated).
   */
  async joinQueue(
    userId: string,
    preferences: MatchPreferences,
    isVideo: boolean,
    vision?: ClientVisionState
  ): Promise<MatchPreferences> {
    const activeKey = `${MatchingService.USER_ACTIVE_PREFIX}:${userId}`;
    const existingSession = await this.redis.get(activeKey);

    if (existingSession && existingSession !== 'none' && existingSession !== 'queued') {
      throw new Error('USER_ALREADY_IN_SESSION');
    }

    if (await isUserTempBanned(this.redis, userId)) {
      throw new Error('USER_TEMP_BANNED');
    }

    const normalizedInterests = (preferences.interests ?? [])
      .map((tag) => sanitizeVibeTag(tag))
      .filter(Boolean)
      .slice(0, 10);

    const normalizedLang = preferences.language?.trim().toLowerCase();
    const sanitizedPrefs: MatchPreferences = {
      country: preferences.country,
      language: normalizedLang && normalizedLang !== 'any' ? normalizedLang : undefined,
      girlsOnly: false,
      interests: normalizedInterests.length > 0 ? [...new Set(normalizedInterests)] : undefined,
    };

    if (preferences.girlsOnly && this.prisma.user?.findUnique) {
      const user = (await this.prisma.user.findUnique({
        where: { id: userId },
        include: { membership: { select: { status: true, currentPeriodEnd: true } } },
      })) as VerifiedUserRow | null;

      if (!(await this.isGirlsOnlyEligible(user))) {
        throw new Error('GIRLS_ONLY_NOT_ELIGIBLE');
      }
      sanitizedPrefs.girlsOnly = true;
    }

    await this.syncBlocksToRedis(userId);

    const now = Date.now();
    const entry: QueueEntry = {
      userId,
      preferences: sanitizedPrefs,
      ...(vision ? { vision } : {}),
      timestamp: now,
      isVideo,
    };

    // Ensure user cannot remain in both video and text queues simultaneously
    const otherPool = MatchingService.poolKey(!isVideo);
    await this.redis.zrem(otherPool, userId);

    await this.redis.set(activeKey, 'queued', 'EX', 300);
    await this.redis.set(
      `${MatchingService.QUEUE_META_PREFIX}:${userId}`,
      JSON.stringify(entry),
      'EX',
      300
    );
    await this.redis.zadd(MatchingService.poolKey(isVideo), now, userId);

    logger.info({ userId, isVideo, preferences: sanitizedPrefs }, 'User joined queue');
    return sanitizedPrefs;
  }

  /**
   * Remove a user cleanly from both queues in O(log N) without KEYS scan.
   */
  async leaveQueue(userId: string): Promise<void> {
    const activeKey = `${MatchingService.USER_ACTIVE_PREFIX}:${userId}`;
    const current = await this.redis.get(activeKey);
    if (!current || current === 'queued') {
      await this.redis.del(activeKey);
    }
    await this.redis.del(`${MatchingService.QUEUE_META_PREFIX}:${userId}`);
    await Promise.all([
      this.redis.zrem(MatchingService.TEXT_QUEUE_POOL, userId),
      this.redis.zrem(MatchingService.VIDEO_QUEUE_POOL, userId),
    ]);

    logger.info({ userId }, 'User left queues');
  }

  /**
   * Atomically find an eligible random partner in the exact matching mode (Video or Text).
   */
  async findMatch(
    userId: string,
    preferences: MatchPreferences,
    isVideo: boolean
  ): Promise<MatchResult | null> {
    const lockAcquired = await this.acquireMatchLock(userId);
    if (!lockAcquired) {
      logger.warn({ userId }, 'Could not acquire match lock');
      return null;
    }

    try {
      const pool = MatchingService.poolKey(isVideo);
      const rawCandidates = await this.redis.zrange(pool, 0, 100);
      if (rawCandidates.length === 0) return null;

      const [blockedByMe, blockedMe, lastPartnerId] = await Promise.all([
        this.redis.smembers(`${MatchingService.USER_BLOCKED_PREFIX}:${userId}`),
        this.redis.smembers(`${MatchingService.USER_BLOCKED_BY_PREFIX}:${userId}`),
        this.redis.get(`${MatchingService.USER_LAST_PARTNER_PREFIX}:${userId}`),
      ]);

      const blockedSet = new Set<string>([...blockedByMe, ...blockedMe]);

      const caller = (await this.prisma.user.findUnique({
        where: { id: userId },
        include: { membership: { select: { status: true, currentPeriodEnd: true } } },
      })) as VerifiedUserRow | null;

      if (!caller || !caller.isActive || caller.isSuspended || caller.allowRandomMatch === false) {
        return null;
      }

      const callerPremium = Boolean(
        caller.membership &&
          caller.membership.status === MembershipStatus.ACTIVE &&
          caller.membership.currentPeriodEnd >= new Date()
      );
      const callerGirlsEligible = await this.isGirlsOnlyEligible(caller);

      const callerMetaStr = await this.redis.get(
        `${MatchingService.QUEUE_META_PREFIX}:${userId}`
      );
      let callerJoinedAt = Date.now();
      let callerVision: ClientVisionState | undefined;
      if (callerMetaStr) {
        try {
          const parsedCallerMeta = JSON.parse(callerMetaStr) as QueueEntry;
          if (typeof parsedCallerMeta.timestamp === 'number') {
            callerJoinedAt = parsedCallerMeta.timestamp;
          }
          callerVision = parsedCallerMeta.vision;
        } catch {
          // Ignore malformed caller metadata
        }
      }
      const callerWaitMs = Math.max(0, Date.now() - callerJoinedAt);

      interface ScoredCandidate {
        partnerId: string;
        rawMember: string;
        partnerRow: VerifiedUserRow;
        partnerPremium: boolean;
        score: number;
      }

      const nonRecentEligible: ScoredCandidate[] = [];
      const recentFallback: ScoredCandidate[] = [];

      for (const rawMember of rawCandidates) {
        let candidateId = rawMember;
        let parsedEntry: QueueEntry | null = null;
        if (rawMember.startsWith('{')) {
          try {
            parsedEntry = JSON.parse(rawMember) as QueueEntry;
            candidateId = parsedEntry.userId;
          } catch {
            continue;
          }
        }

        if (!candidateId || candidateId === userId || blockedSet.has(candidateId)) {
          continue;
        }

        const candidateStatus = await this.redis.get(
          `${MatchingService.USER_ACTIVE_PREFIX}:${candidateId}`
        );
        if (candidateStatus !== 'queued') {
          await this.redis.zrem(pool, rawMember);
          continue;
        }

        // Load candidate metadata if present
        let candidatePrefs: MatchPreferences = parsedEntry?.preferences ?? {};
        let candidateVision: ClientVisionState | undefined = parsedEntry?.vision;
        let candidateJoinedAt = parsedEntry?.timestamp ?? Date.now();
        let hasQueueMetadata = Boolean(parsedEntry);
        if (!parsedEntry) {
          const metaStr = await this.redis.get(`${MatchingService.QUEUE_META_PREFIX}:${candidateId}`);
          if (metaStr) {
            try {
              const meta = JSON.parse(metaStr) as QueueEntry;
              if (meta.isVideo !== isVideo) continue;
              candidatePrefs = meta.preferences ?? {};
              candidateVision = meta.vision;
              hasQueueMetadata = true;
              if (typeof meta.timestamp === 'number') {
                candidateJoinedAt = meta.timestamp;
              }
            } catch {
              // Ignore malformed meta
            }
          }
        } else if (parsedEntry.isVideo !== isVideo) {
          continue;
        }
        const candidateWaitMs = Math.max(0, Date.now() - candidateJoinedAt);

        const partnerRow = (await this.prisma.user.findUnique({
          where: { id: candidateId },
          include: { membership: { select: { status: true, currentPeriodEnd: true } } },
        })) as VerifiedUserRow | null;

        if (
          !partnerRow ||
          !partnerRow.isActive ||
          partnerRow.isSuspended ||
          partnerRow.allowRandomMatch === false ||
          partnerRow.isAdult === false
        ) {
          continue;
        }

        const partnerPremium = Boolean(
          (partnerRow.membership &&
            partnerRow.membership.status === MembershipStatus.ACTIVE &&
            partnerRow.membership.currentPeriodEnd >= new Date()) ||
            (partnerRow.isPlus === true && partnerRow.plusExpiresAt && partnerRow.plusExpiresAt >= new Date())
        );

        // Server-side Girls-Only Plus matching rule:
        // Verified Plus member requesting Girls-Only strictly matches peers whose live client CV
        // classification is `female` with sufficient confidence (never exposing scores to clients).
        // Peers with `unknown` remain cleanly eligible in the normal random pool.
        if (preferences.girlsOnly) {
          if (!callerGirlsEligible) continue;
          if (isVideo) {
            if (!MatchingService.isFemaleVisionEligible(candidateVision)) {
              continue;
            }
          } else if (!(await this.isGirlsOnlyEligible(partnerRow))) {
            continue;
          }
        }
        if (candidatePrefs.girlsOnly) {
          const candidateGirlsOk = await this.isGirlsOnlyEligible(partnerRow);
          if (!candidateGirlsOk) continue;
          if (isVideo) {
            if (!MatchingService.isFemaleVisionEligible(callerVision)) {
              continue;
            }
          } else if (!callerGirlsEligible) {
            continue;
          }
        }

        // Strict language isolation:
        // Telugu matches ONLY Telugu, Hindi matches ONLY Hindi, English matches ONLY English,
        // and Global Queue ('any') matches Global Queue ('any').
        const callerLang = MatchingService.normalizeLanguage(preferences.language);
        const partnerLang = MatchingService.normalizeLanguage(
          hasQueueMetadata ? candidatePrefs.language : partnerRow.language
        );
        const exactLangMatch = callerLang === partnerLang;

        if (!exactLangMatch) {
          continue;
        }

        // 2) Vibes: require >= 1 shared tag during first 8s when both specify tags; relax after 8s
        const callerInterests = new Set(
          (preferences.interests ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean)
        );
        const partnerInterests = new Set(
          (candidatePrefs.interests ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean)
        );
        let sharedVibes = 0;
        for (const tag of partnerInterests) {
          if (callerInterests.has(tag)) {
            sharedVibes += 1;
          }
        }

        if (
          callerInterests.size > 0 &&
          partnerInterests.size > 0 &&
          sharedVibes === 0 &&
          callerWaitMs < MatchingService.VIBE_RELAX_MS &&
          candidateWaitMs < MatchingService.VIBE_RELAX_MS
        ) {
          continue;
        }

        // Score compatibility prioritizing shared vibes first, then exact language & country affinity
        let score = sharedVibes * 15;
        if (exactLangMatch && callerLang !== 'any') {
          score += 6;
        }
        if (preferences.country && partnerRow.country === preferences.country) {
          score += 1;
        }

        const scored: ScoredCandidate = {
          partnerId: candidateId,
          rawMember,
          partnerRow,
          partnerPremium,
          score,
        };

        if (lastPartnerId && candidateId === lastPartnerId) {
          const skipCooldown = await this.redis.get(
            MatchingService.skipPairKey(userId, candidateId, callerLang)
          );
          if (!skipCooldown) {
            recentFallback.push(scored);
          }
        } else {
          nonRecentEligible.push(scored);
        }
      }

      const candidatePool =
        nonRecentEligible.length > 0 ? nonRecentEligible : recentFallback;
      if (candidatePool.length === 0) return null;

      // Sort descending by affinity score, preserving FIFO queue order on ties
      candidatePool.sort((a, b) => b.score - a.score);

      for (const chosen of candidatePool) {
        const partnerLock = await this.acquireMatchLock(chosen.partnerId);
        if (!partnerLock) continue;

        try {
          // Verify partner still queued and atomically dequeue BOTH peers
          const removedPartner = await this.redis.zrem(pool, chosen.rawMember);
          if (removedPartner === 0) continue;

          await Promise.all([
            this.redis.zrem(pool, userId),
            this.redis.del(`${MatchingService.QUEUE_META_PREFIX}:${userId}`),
            this.redis.del(`${MatchingService.QUEUE_META_PREFIX}:${chosen.partnerId}`),
          ]);

          const session = await this.createSession(userId, chosen.partnerId, isVideo);

          await Promise.all([
            this.redis.set(`${MatchingService.USER_ACTIVE_PREFIX}:${userId}`, session.id, 'EX', 86400),
            this.redis.set(
              `${MatchingService.USER_ACTIVE_PREFIX}:${chosen.partnerId}`,
              session.id,
              'EX',
              86400
            ),
            this.redis.set(
              `${MatchingService.USER_LAST_PARTNER_PREFIX}:${userId}`,
              chosen.partnerId,
              'EX',
              300
            ),
            this.redis.set(
              `${MatchingService.USER_LAST_PARTNER_PREFIX}:${chosen.partnerId}`,
              userId,
              'EX',
              300
            ),
          ]);

          const nextStatus = isVideo ? UserStatus.IN_VIDEO_CHAT : UserStatus.IN_TEXT_CHAT;
          await this.prisma.user.updateMany({
            where: { id: { in: [userId, chosen.partnerId] } },
            data: { status: nextStatus },
          });

          logger.info(
            { userId, partnerId: chosen.partnerId, sessionId: session.id, isVideo },
            'Matched two live users cleanly'
          );

          return {
            partnerId: chosen.partnerId,
            partnerProfile: this.toPublicPartner(chosen.partnerRow, chosen.partnerPremium),
            callerProfile: this.toPublicPartner(caller, callerPremium),
            sessionId: session.id,
          };
        } finally {
          await this.releaseMatchLock(chosen.partnerId);
        }
      }

      return null;
    } finally {
      await this.releaseMatchLock(userId);
    }
  }

  private async createSession(userId1: string, userId2: string, isVideo: boolean) {
    if (isVideo) {
      return this.prisma.videoSession.create({
        data: {
          user1Id: userId1,
          user2Id: userId2,
          status: SessionStatus.CONNECTING,
        },
      });
    }

    return this.prisma.textSession.create({
      data: {
        user1Id: userId1,
        user2Id: userId2,
        status: SessionStatus.ACTIVE,
      },
    });
  }

  /**
   * Atomically terminate a video or text session and free both users cleanly without
   * clobbering any newer active session or queued state created concurrently.
   */
  async endSession(sessionId: string, isVideo: boolean, userId: string): Promise<string | null> {
    const partnerId = await this.getPartnerId(sessionId, isVideo, userId);

    if (isVideo) {
      const existing = await this.prisma.videoSession.findUnique({
        where: { id: sessionId },
        select: { connectedAt: true, status: true },
      });
      if (!existing || existing.status === SessionStatus.ENDED) {
        await this.clearActiveSessionIfMatching(userId, sessionId);
        return null;
      }

      const duration = existing.connectedAt
        ? Math.max(0, Math.round((Date.now() - existing.connectedAt.getTime()) / 1000))
        : null;

      if (typeof this.prisma.videoSession.updateMany === 'function') {
        const claimed = await this.prisma.videoSession.updateMany({
          where: { id: sessionId, status: { not: SessionStatus.ENDED } },
          data: {
            status: SessionStatus.ENDED,
            endedAt: new Date(),
            duration,
          },
        });
        if (claimed.count === 0) {
          await this.clearActiveSessionIfMatching(userId, sessionId);
          return null;
        }
      } else {
        await this.prisma.videoSession.update({
          where: { id: sessionId },
          data: {
            status: SessionStatus.ENDED,
            endedAt: new Date(),
            duration,
          },
        });
      }
    } else {
      const existing = await this.prisma.textSession.findUnique?.({
        where: { id: sessionId },
        select: { status: true },
      });
      if (existing && existing.status === SessionStatus.ENDED) {
        await this.clearActiveSessionIfMatching(userId, sessionId);
        return null;
      }

      const claimed = await this.prisma.textSession.updateMany({
        where: { id: sessionId, status: { not: SessionStatus.ENDED } },
        data: { status: SessionStatus.ENDED, endedAt: new Date() },
      });
      if (claimed && typeof claimed.count === 'number' && claimed.count === 0) {
        await this.clearActiveSessionIfMatching(userId, sessionId);
        return null;
      }
    }

    if (partnerId) {
      await Promise.all([
        this.clearActiveSessionIfMatching(userId, sessionId),
        this.clearActiveSessionIfMatching(partnerId, sessionId),
        this.prisma.user.updateMany({
          where: { id: { in: [userId, partnerId] } },
          data: { status: UserStatus.ONLINE },
        }),
      ]);
    } else {
      await Promise.all([
        this.clearActiveSessionIfMatching(userId, sessionId),
        this.prisma.user.update({
          where: { id: userId },
          data: { status: UserStatus.ONLINE },
        }),
      ]);
    }

    logger.info({ sessionId, userId, partnerId, isVideo }, 'Session ended cleanly');
    return partnerId;
  }

  private async clearActiveSessionIfMatching(userId: string, sessionId: string): Promise<void> {
    const activeKey = `${MatchingService.USER_ACTIVE_PREFIX}:${userId}`;
    const current = await this.redis.get(activeKey);
    if (!current || current === sessionId) {
      await this.redis.set(activeKey, 'none', 'EX', 86400);
    }
  }

  private async getPartnerId(
    sessionId: string,
    isVideo: boolean,
    userId: string
  ): Promise<string | null> {
    if (isVideo) {
      const session = await this.prisma.videoSession.findUnique({
        where: { id: sessionId },
        select: { user1Id: true, user2Id: true },
      });
      if (!session) return null;
      return session.user1Id === userId ? session.user2Id : session.user1Id;
    }

    const session = await this.prisma.textSession.findUnique({
      where: { id: sessionId },
      select: { user1Id: true, user2Id: true },
    });
    if (!session) return null;
    return session.user1Id === userId ? session.user2Id : session.user1Id;
  }

  /**
   * Bidirectional block + immediate termination of any shared active video or text session.
   */
  async blockUser(blockerId: string, blockedId: string): Promise<string | null> {
    await Promise.all([
      this.redis.sadd(`${MatchingService.USER_BLOCKED_PREFIX}:${blockerId}`, blockedId),
      this.redis.sadd(`${MatchingService.USER_BLOCKED_BY_PREFIX}:${blockedId}`, blockerId),
    ]);

    const [sessionId1, sessionId2] = await Promise.all([
      this.redis.get(`${MatchingService.USER_ACTIVE_PREFIX}:${blockerId}`),
      this.redis.get(`${MatchingService.USER_ACTIVE_PREFIX}:${blockedId}`),
    ]);

    if (
      sessionId1 &&
      sessionId1 === sessionId2 &&
      sessionId1 !== 'none' &&
      sessionId1 !== 'queued'
    ) {
      const videoSession = await this.prisma.videoSession?.findUnique?.({
        where: { id: sessionId1 },
        select: { id: true },
      });
      await this.endSession(sessionId1, Boolean(videoSession), blockerId);
      return sessionId1;
    }

    return null;
  }

  async unblockUser(blockerId: string, blockedId: string): Promise<void> {
    await Promise.all([
      this.redis.srem(`${MatchingService.USER_BLOCKED_PREFIX}:${blockerId}`, blockedId),
      this.redis.srem(`${MatchingService.USER_BLOCKED_BY_PREFIX}:${blockedId}`, blockerId),
    ]);
  }

  async isInQueue(userId: string): Promise<boolean> {
    const status = await this.redis.get(`${MatchingService.USER_ACTIVE_PREFIX}:${userId}`);
    return status === 'queued';
  }

  async updateQueueVisionState(userId: string, vision: ClientVisionState): Promise<void> {
    const metaKey = `${MatchingService.QUEUE_META_PREFIX}:${userId}`;
    const raw = await this.redis.get(metaKey);
    if (!raw) return;
    try {
      const entry = JSON.parse(raw) as QueueEntry;
      entry.vision = vision;
      await this.redis.set(metaKey, JSON.stringify(entry), 'EX', 300);
    } catch {
      // Ignore malformed queue meta
    }
  }

  async getQueueStats(): Promise<Record<string, number>> {
    const [textCount, videoCount] = await Promise.all([
      this.redis.zcard(MatchingService.TEXT_QUEUE_POOL),
      this.redis.zcard(MatchingService.VIDEO_QUEUE_POOL),
    ]);
    return {
      textQueue: textCount,
      videoQueue: videoCount,
    };
  }
}
