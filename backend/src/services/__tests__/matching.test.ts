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
        updateMany: vi.fn(),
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

  it('relaxes vibe tags after 8s within the same language while keeping languages strictly isolated', async () => {
    const kv = new Map<string, string>();
    const zsets = new Map<string, string[]>();
    const sets = new Map<string, Set<string>>();

    mockRedis.get.mockImplementation(async (key: string) => kv.get(key) ?? null);
    mockRedis.set.mockImplementation(async (key: string, val: string, _ex?: string, _ttl?: number, nx?: string) => {
      if (nx === 'NX' && kv.has(key)) return null;
      kv.set(key, val);
      return 'OK';
    });
    mockRedis.del.mockImplementation(async (...keys: string[]) => {
      for (const k of keys) kv.delete(k);
      return 1;
    });
    mockRedis.zadd.mockImplementation(async (key: string, _score: number, member: string) => {
      const arr = zsets.get(key) || [];
      if (!arr.includes(member)) arr.push(member);
      zsets.set(key, arr);
      return 1;
    });
    mockRedis.zrem.mockImplementation(async (key: string, member: string) => {
      const arr = zsets.get(key) || [];
      zsets.set(key, arr.filter((m) => m !== member));
      return 1;
    });
    mockRedis.zrange.mockImplementation(async (key: string) => [...(zsets.get(key) || [])]);
    mockRedis.smembers.mockImplementation(async (key: string) => [...(sets.get(key) || [])]);
    mockRedis.sadd.mockImplementation(async (key: string, ...members: string[]) => {
      const s = sets.get(key) || new Set<string>();
      members.forEach((m) => s.add(m));
      sets.set(key, s);
      return 1;
    });

    mockPrisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({
      id: where.id,
      username: where.id,
      displayName: where.id,
      country: 'IN',
      language: 'en', // Even if DB profile defaults to 'en', strict queue prefs rule
      gender: 'UNSPECIFIED',
      isActive: true,
      isSuspended: false,
      membership: null,
    }));
    mockPrisma.textSession.create.mockResolvedValue({ id: 'session-relaxed-1' });
    mockPrisma.user.updateMany.mockResolvedValue({ count: 2 });

    const baseTime = 1_700_000_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(baseTime);

    try {
      await matchingService.joinQueue('u-te-music', { language: 'te', interests: ['music'] }, false);
      await matchingService.joinQueue('u-te-gaming', { language: 'te', interests: ['gaming'] }, false);
      await matchingService.joinQueue('u-en-gaming', { language: 'en', interests: ['gaming'] }, false);
      await matchingService.joinQueue('u-global', {}, false);

      // t=0: strict vibes + language -> u-te-music does not match u-te-gaming or u-en-gaming or u-global
      const t0Match = await matchingService.findMatch('u-te-music', { language: 'te', interests: ['music'] }, false);
      expect(t0Match).toBeNull();

      // t=+8.5s: vibes relax within same language ('te'), still strictly excludes 'en' and Global
      nowSpy.mockReturnValue(baseTime + 8500);
      const t8Match = await matchingService.findMatch('u-te-music', { language: 'te', interests: ['music'] }, false);
      expect(t8Match).not.toBeNull();
      expect(t8Match.partnerId).toBe('u-te-gaming');

      // t=+12s: Telugu solo does NOT leak into English or Global queue; Hindi matches Hindi strictly
      nowSpy.mockReturnValue(baseTime);
      await matchingService.joinQueue('u-te-solo', { language: 'te' }, false);
      await matchingService.joinQueue('u-hi-1', { language: 'hi' }, false);
      await matchingService.joinQueue('u-hi-2', { language: 'hi' }, false);
      nowSpy.mockReturnValue(baseTime + 12_000);
      const isolatedTe = await matchingService.findMatch('u-te-solo', { language: 'te' }, false);
      expect(isolatedTe).toBeNull();

      const hindiMatch = await matchingService.findMatch('u-hi-1', { language: 'hi' }, false);
      expect(hindiMatch).not.toBeNull();
      expect(hindiMatch.partnerId).toBe('u-hi-2');
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('prevents immediate rematch in same language after skip while allowing immediate match after switching language or with a 3rd stranger', async () => {
    const kv = new Map<string, string>();
    const zsets = new Map<string, string[]>();

    mockRedis.get.mockImplementation(async (key: string) => kv.get(key) ?? null);
    mockRedis.set.mockImplementation(async (key: string, val: string, _ex?: string, _ttl?: number, nx?: string) => {
      if (nx === 'NX' && kv.has(key)) return null;
      kv.set(key, val);
      return 'OK';
    });
    mockRedis.del.mockImplementation(async (...keys: string[]) => {
      for (const k of keys) kv.delete(k);
      return 1;
    });
    mockRedis.zadd.mockImplementation(async (key: string, _score: number, member: string) => {
      const arr = zsets.get(key) || [];
      if (!arr.includes(member)) arr.push(member);
      zsets.set(key, arr);
      return 1;
    });
    mockRedis.zrem.mockImplementation(async (key: string, member: string) => {
      const arr = zsets.get(key) || [];
      zsets.set(key, arr.filter((m) => m !== member));
      return 1;
    });
    mockRedis.zrange.mockImplementation(async (key: string) => [...(zsets.get(key) || [])]);
    mockRedis.smembers.mockResolvedValue([]);

    mockPrisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({
      id: where.id,
      username: where.id,
      displayName: where.id,
      country: 'US',
      language: 'en',
      isActive: true,
      isSuspended: false,
      isAdult: true,
      allowRandomMatch: true,
      membership: null,
    }));
    mockPrisma.videoSession.create.mockResolvedValue({ id: 'vid-s1' });
    mockPrisma.videoSession.findUnique.mockResolvedValue({
      user1Id: 'user-a',
      user2Id: 'user-b',
      status: 'ACTIVE',
      connectedAt: null,
    });
    mockPrisma.videoSession.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    mockPrisma.user.updateMany.mockResolvedValue({ count: 2 });

    await matchingService.joinQueue('user-a', { language: 'en' }, true);
    await matchingService.joinQueue('user-b', { language: 'en' }, true);
    const firstMatch = await matchingService.findMatch('user-a', { language: 'en' }, true);
    expect(firstMatch?.partnerId).toBe('user-b');

    // User A skips User B cleanly in 'en'; simultaneous endSession from User B sees count=0 and does not double-end
    const wonPartner = await matchingService.endSession('vid-s1', true, 'user-a');
    expect(wonPartner).toBe('user-b');
    await matchingService.markSkippedPair('user-a', 'user-b', 'en');

    await matchingService.joinQueue('user-a', { language: 'en' }, true);
    await matchingService.joinQueue('user-b', { language: 'en' }, true);
    // Simulate B's delayed concurrent endSession arriving AFTER B already re-queued:
    const lostPartner = await matchingService.endSession('vid-s1', true, 'user-b');
    expect(lostPartner).toBeNull();
    expect(kv.get('user:active:user-b')).toBe('queued');

    // Alone in queue right after skip in 'en' -> A does not immediately rematch B
    const immediateRematch = await matchingService.findMatch('user-a', { language: 'en' }, true);
    expect(immediateRematch).toBeNull();

    // Switching BOTH devices to Telugu ('te') immediately allows matching 'te' <-> 'te'
    mockPrisma.videoSession.create.mockResolvedValue({ id: 'vid-te-1' });
    await matchingService.joinQueue('user-a', { language: 'te' }, true);
    await matchingService.joinQueue('user-b', { language: 'te' }, true);
    const teluguMatch = await matchingService.findMatch('user-a', { language: 'te' }, true);
    expect(teluguMatch?.partnerId).toBe('user-b');
    expect(teluguMatch?.sessionId).toBe('vid-te-1');

    // End Telugu call cleanly before re-joining English queue
    mockPrisma.videoSession.updateMany.mockResolvedValueOnce({ count: 1 });
    await matchingService.endSession('vid-te-1', true, 'user-a');

    // New stranger C joins while A is searching in 'en' -> A connects with C immediately
    await matchingService.joinQueue('user-a', { language: 'en' }, true);
    mockPrisma.videoSession.create.mockResolvedValue({ id: 'vid-s2' });
    await matchingService.joinQueue('user-c', { language: 'en' }, true);
    const matchWithC = await matchingService.findMatch('user-a', { language: 'en' }, true);
    expect(matchWithC).not.toBeNull();
    expect(matchWithC?.partnerId).toBe('user-c');
    expect(matchWithC?.sessionId).toBe('vid-s2');
  });

  it('filters Plus Girls-Only to live female CV classifications while keeping unknown eligible in normal random pool', async () => {
    const kv = new Map<string, string>();
    const zsets = new Map<string, string[]>();

    mockRedis.get.mockImplementation(async (key: string) => kv.get(key) ?? null);
    mockRedis.set.mockImplementation(async (key: string, val: string, _ex?: string, _ttl?: number, nx?: string) => {
      if (nx === 'NX' && kv.has(key)) return null;
      kv.set(key, val);
      return 'OK';
    });
    mockRedis.del.mockImplementation(async (...keys: string[]) => {
      for (const k of keys) kv.delete(k);
      return 1;
    });
    mockRedis.zadd.mockImplementation(async (key: string, _score: number, member: string) => {
      const arr = zsets.get(key) || [];
      if (!arr.includes(member)) arr.push(member);
      zsets.set(key, arr);
      return 1;
    });
    mockRedis.zrem.mockImplementation(async (key: string, member: string) => {
      const arr = zsets.get(key) || [];
      zsets.set(key, arr.filter((m) => m !== member));
      return 1;
    });
    mockRedis.zrange.mockImplementation(async (key: string) => [...(zsets.get(key) || [])]);
    mockRedis.smembers.mockResolvedValue([]);

    mockPrisma.membershipConfig.findUnique.mockResolvedValue({ girlsOnlyEnabled: true });
    mockPrisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({
      id: where.id,
      email: where.id === 'plus-caller' ? 'plus@randomvibz.com' : `guest_${where.id}@guest.randomvibz.local`,
      username: where.id,
      displayName: where.id,
      country: 'IN',
      language: 'en',
      isActive: true,
      isSuspended: false,
      isAdult: true,
      allowRandomMatch: true,
      membership:
        where.id === 'plus-caller'
          ? { status: 'ACTIVE', currentPeriodEnd: new Date(Date.now() + 86400_000) }
          : null,
    }));
    mockPrisma.videoSession.create.mockResolvedValue({ id: 'vid-girls-1' });
    mockPrisma.user.updateMany.mockResolvedValue({ count: 2 });

    await matchingService.joinQueue('plus-caller', { language: 'en', girlsOnly: true }, true, {
      faceVisible: true,
      estimatedGender: 'female',
      confidence: 0.91,
    });
    await matchingService.joinQueue('peer-male', { language: 'en' }, true, {
      faceVisible: true,
      estimatedGender: 'male',
      confidence: 0.92,
    });
    await matchingService.joinQueue('peer-unknown', { language: 'en' }, true, {
      faceVisible: true,
      estimatedGender: 'unknown',
      confidence: 0.3,
    });

    // Neither 'male' nor 'unknown' matches a Plus user requesting Girls-Only
    const noMatchYet = await matchingService.findMatch('plus-caller', { language: 'en', girlsOnly: true }, true);
    expect(noMatchYet).toBeNull();

    // Normal free user still matches 'unknown' peer in the random pool
    await matchingService.joinQueue('free-caller', { language: 'en' }, true, {
      faceVisible: true,
      estimatedGender: 'male',
      confidence: 0.85,
    });
    mockPrisma.videoSession.create.mockResolvedValueOnce({ id: 'vid-free-1' });
    const freeMatch = await matchingService.findMatch('free-caller', { language: 'en' }, true);
    expect(freeMatch?.partnerId).toBe('peer-male');

    // High-confidence female peer enters -> Plus Girls-Only user matches her (without leaking scores)
    await matchingService.joinQueue('peer-female', { language: 'en' }, true, {
      faceVisible: true,
      estimatedGender: 'female',
      confidence: 0.88,
    });
    const girlsMatch = await matchingService.findMatch('plus-caller', { language: 'en', girlsOnly: true }, true);
    expect(girlsMatch?.partnerId).toBe('peer-female');
    expect((girlsMatch?.partnerProfile as Record<string, unknown>)?.estimatedGender).toBeUndefined();
    expect((girlsMatch?.partnerProfile as Record<string, unknown>)?.confidence).toBeUndefined();
    expect(girlsMatch?.partnerProfile.flag).toBe('🇮🇳');
    expect(girlsMatch?.partnerProfile.countryName).toBe('India');
  });
});
