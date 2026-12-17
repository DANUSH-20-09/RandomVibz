// Matching Service Unit Tests
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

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
      block: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      textSession: {
        create: vi.fn(),
        findUnique: vi.fn(),
        updateMany: vi.fn(),
      },
      videoSession: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      membershipConfig: {
        findUnique: vi.fn(),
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
    MembershipStatus: {
      ACTIVE: 'ACTIVE',
      CANCELED: 'CANCELED',
      EXPIRED: 'EXPIRED',
      PAST_DUE: 'PAST_DUE',
    },
    GenderOption: {
      FEMALE: 'FEMALE',
      MALE: 'MALE',
      NON_BINARY: 'NON_BINARY',
      UNSPECIFIED: 'UNSPECIFIED',
    },
  };
});

describe('MatchingService', () => {
  let mockRedis: any;
  let mockPrisma: any;
  let matchingService: any;

  beforeEach(async () => {
    vi.resetModules();
    const Redis = (await import('ioredis')).default;
    mockRedis = new Redis();
    const { PrismaClient } = await import('@prisma/client');
    mockPrisma = new PrismaClient();
    const { MatchingService } = await import('../matching.js');
    matchingService = new MatchingService(mockRedis, mockPrisma);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('rejects joinQueue when user is already in an active session', async () => {
    mockRedis.get.mockResolvedValue('session-123');
    await expect(
      matchingService.joinQueue('user-1', { country: 'US' }, false)
    ).rejects.toThrow('USER_ALREADY_IN_SESSION');
  });

  it('rejects Girls-Only queue requests from non-eligible users', async () => {
    mockRedis.get.mockResolvedValue(null);
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      gender: 'MALE',
      genderConsentAt: null,
      membership: null,
    });

    await expect(
      matchingService.joinQueue('user-1', { girlsOnly: true }, true)
    ).rejects.toThrow('GIRLS_ONLY_NOT_ELIGIBLE');
  });

  it('adds user to mode-isolated queue cleanly', async () => {
    mockRedis.get.mockResolvedValue(null);
    mockRedis.zadd.mockResolvedValue(1);

    await matchingService.joinQueue('user-1', { country: 'US', language: 'en' }, true);

    expect(mockRedis.set).toHaveBeenCalledWith('user:active:user-1', 'queued', 'EX', 300);
    expect(mockRedis.zrem).toHaveBeenCalledWith('queue:text:pool', 'user-1');
    expect(mockRedis.zadd).toHaveBeenCalledWith('queue:video:pool', expect.any(Number), 'user-1');
  });

  it('removes user from both queues cleanly in leaveQueue', async () => {
    mockRedis.get.mockResolvedValue('queued');
    await matchingService.leaveQueue('user-1');

    expect(mockRedis.del).toHaveBeenCalledWith('user:active:user-1');
    expect(mockRedis.zrem).toHaveBeenCalledWith('queue:text:pool', 'user-1');
    expect(mockRedis.zrem).toHaveBeenCalledWith('queue:video:pool', 'user-1');
  });

  it('skips self and avoids recent partners when alternatives exist, dequeuing both users', async () => {
    mockRedis.zrange.mockResolvedValue(['user-1', 'user-2', 'user-3']);
    mockRedis.smembers.mockResolvedValue([]);
    mockRedis.get.mockImplementation((key: string) => {
      if (key === 'user:last_partner:user-1') return Promise.resolve('user-2');
      if (key.startsWith('user:active:')) return Promise.resolve('queued');
      return Promise.resolve(null);
    });
    mockRedis.set.mockResolvedValue('OK');
    mockRedis.zrem.mockResolvedValue(1);

    mockPrisma.user.findUnique.mockImplementation(({ where }: any) => {
      const id = where.id;
      return Promise.resolve({
        id,
        username: `user_${id}`,
        displayName: `User ${id}`,
        avatarUrl: null,
        country: 'US',
        language: 'en',
        isActive: true,
        isSuspended: false,
        isAdult: true,
        allowRandomMatch: true,
      });
    });

    mockPrisma.textSession.create.mockResolvedValue({ id: 'sess-99' });

    const match = await matchingService.findMatch('user-1', { language: 'en' }, false);

    expect(match).not.toBeNull();
    expect(match.partnerId).toBe('user-3'); // Avoided recent partner user-2
    expect(match.callerProfile.id).toBe('user-1');
    expect(mockRedis.zrem).toHaveBeenCalledWith('queue:text:pool', 'user-3');
    expect(mockRedis.zrem).toHaveBeenCalledWith('queue:text:pool', 'user-1');
  });

  it('enforces bidirectional block check (blocks either direction)', async () => {
    mockRedis.zrange.mockResolvedValue(['user-2']);
    mockRedis.smembers.mockImplementation((key: string) =>
      key.startsWith('user:blocked_by:') ? Promise.resolve(['user-2']) : Promise.resolve([])
    );
    mockRedis.set.mockResolvedValue('OK');
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      username: 'u1',
      isActive: true,
      isSuspended: false,
    });

    const match = await matchingService.findMatch('user-1', {}, false);
    expect(match).toBeNull();
  });
});
