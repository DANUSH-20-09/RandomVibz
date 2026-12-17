// Matching Service Unit Tests
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock ioredis and Prisma at the module level
vi.mock('ioredis', () => {
  return {
    default: vi.fn().mockImplementation(() => ({
      get: vi.fn(),
      set: vi.fn(),
      del: vi.fn(),
      zadd: vi.fn(),
      zrem: vi.fn(),
      zrange: vi.fn(),
      zcard: vi.fn(),
      smembers: vi.fn(),
      sadd: vi.fn(),
      srem: vi.fn(),
      keys: vi.fn(),
      on: vi.fn(),
    })),
  };
});

vi.mock('@prisma/client', () => {
  return {
    PrismaClient: vi.fn().mockImplementation(() => ({
      user: {
        findUnique: vi.fn(),
        updateMany: vi.fn(),
        update: vi.fn(),
      },
      textSession: {
        create: vi.fn(),
      },
      videoSession: {
        create: vi.fn(),
      },
      $disconnect: vi.fn(),
    })),
    UserStatus: {
      ONLINE: 'ONLINE',
      OFFLINE: 'OFFLINE',
      IN_TEXT_CHAT: 'IN_TEXT_CHAT',
      IN_VIDEO_CHAT: 'IN_VIDEO_CHAT',
    },
    SessionStatus: {
      CONNECTING: 'CONNECTING',
      ACTIVE: 'ACTIVE',
      ENDED: 'ENDED',
      FAILED: 'FAILED',
    },
  };
});

// Import after mocks
import { MatchingService } from '../matching.js';

describe('MatchingService', () => {
  let mockRedis: any;
  let mockPrisma: any;
  let matchingService: any;

  beforeEach(async () => {
    // Reset modules
    vi.resetModules();

    // Get the mocked Redis instance
    const Redis = (await import('ioredis')).default;
    mockRedis = new Redis();

    // Get the mocked PrismaClient
    const { PrismaClient } = await import('@prisma/client');
    mockPrisma = new PrismaClient();

    // Import the service after mocks are set up
    const { MatchingService } = await import('../matching.js');
    matchingService = new MatchingService(mockRedis, mockPrisma);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('joinQueue', () => {
    it('should throw error if user already in session', async () => {
      mockRedis.get.mockResolvedValue('session-123');

      await expect(matchingService.joinQueue('user-1', { country: 'US' }, false))
        .rejects.toThrow('USER_ALREADY_IN_SESSION');
    });

    it('should add user to queue when not in session', async () => {
      mockRedis.get.mockResolvedValue(null);
      mockRedis.zadd.mockResolvedValue(1);

      await matchingService.joinQueue('user-1', { country: 'US', language: 'en' }, false);

      expect(mockRedis.set).toHaveBeenCalledWith('user:active:user-1', 'queued', 'EX', 300);
      expect(mockRedis.zadd).toHaveBeenCalled();
    });
  });

  describe('leaveQueue', () => {
    it('should remove user from all queues', async () => {
      mockRedis.keys.mockResolvedValue(['queue:text:US:en', 'queue:video:US:en']);
      mockRedis.zrange.mockResolvedValue(['{"userId":"user-1","preferences":{"country":"US","language":"en"},"timestamp":123,"isVideo":false}']);
      mockRedis.zrem.mockResolvedValue(1);

      await matchingService.leaveQueue('user-1');

      expect(mockRedis.del).toHaveBeenCalledWith('user:active:user-1');
      expect(mockRedis.zrem).toHaveBeenCalled();
    });
  });

  describe('acquireMatchLock', () => {
    it('should acquire lock when available', async () => {
      mockRedis.set.mockResolvedValue('OK');

      const result = await matchingService['acquireMatchLock']('user-1');
      expect(result).toBe(true);
    });

    it('should fail to acquire lock when already taken', async () => {
      mockRedis.set.mockResolvedValue(null);

      const result = await matchingService['acquireMatchLock']('user-1');
      expect(result).toBe(false);
    });
  });

  describe('findCandidateInQueue / findMatch', () => {
    it('should skip self and blocked users', async () => {
      // Mock the internal behavior for findMatch
      // We need to mock the queue to return candidates
      mockRedis.zrange.mockResolvedValue([
        JSON.stringify({ userId: 'user-1', preferences: { country: 'US' }, timestamp: 123, isVideo: false }),
        JSON.stringify({ userId: 'user-2', preferences: { country: 'US' }, timestamp: 124, isVideo: false }),
      ]);

      // Mock the active status check - user-2 is queued
      mockRedis.get.mockImplementation((key: string) => {
        if (key === 'user:active:user-2') return Promise.resolve('queued');
        return Promise.resolve(null);
      });

      mockRedis.zrem.mockResolvedValue(1);

      // Mock Prisma user lookup
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-2',
        username: 'testuser',
        avatarUrl: null,
        country: 'US',
        language: 'en',
        isActive: true,
        isSuspended: false,
      });

      mockRedis.smembers.mockResolvedValue([]);

      // Also need to mock the session creation
      mockPrisma.textSession.create.mockResolvedValue({ id: 'session-123' });
      mockPrisma.user.updateMany.mockResolvedValue({ count: 2 });
      mockRedis.set.mockResolvedValue('OK');

      const match = await matchingService.findMatch('user-1', { country: 'US' }, false);

      // Should match user-2 (not self)
      expect(match).not.toBeNull();
      if (match) {
        expect(match.partnerId).toBe('user-2');
      }
    });

    it('should skip blocked users', async () => {
      // Only user-2 in queue, but user-2 is blocked by user-1
      mockRedis.zrange.mockResolvedValue([
        JSON.stringify({ userId: 'user-2', preferences: { country: 'US' }, timestamp: 123, isVideo: false }),
      ]);
      mockRedis.smembers.mockResolvedValue(['user-2']);
      mockRedis.get.mockResolvedValue('queued');

      const match = await matchingService.findMatch('user-1', { country: 'US' }, false);

      // Should not match user-2 because blocked
      expect(match).toBeNull();
    });
  });
});