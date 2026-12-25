// Random Vibz Backend - Real-Time WebSocket Signaling & Messaging Handler
import crypto from 'crypto';
import { FastifyInstance, FastifyRequest } from 'fastify';
import { WebSocket } from 'ws';
import jwt from 'jsonwebtoken';
import {
  ClientMessage,
  ServerMessage,
  JwtPayload,
  UserStatus,
  MatchPreferences,
  ReportReason,
  type ClientVisionState,
} from '@randomvibz/shared';
import { SessionStatus, SignalType, UserRole } from '@prisma/client';
import { config, isOriginAllowed } from '../config.js';
import { MatchingService } from '../services/matching.js';
import { PubSubService, PUBSUB_CHANNELS } from '../services/pubsub.js';
import {
  evaluateReportThreshold,
  hashIpAddress,
  isUserTempBanned,
  moderateChatMessage,
  recordModerationStrike,
  sanitizeChatText,
} from '../services/moderation.js';
import { resolveGeoFromRequest } from '../services/geo.service.js';
import { generateAccessToken } from '../services/auth-tokens.js';
import { consumeRateLimit } from '../utils/rate-limiter.js';
import { logger } from '../utils/logger.js';

interface AuthenticatedWebSocket extends WebSocket {
  userId?: string;
  user?: JwtPayload;
  activeSessionId?: string;
  activeMode?: 'text' | 'video';
  presenceId?: string;
  clientIpHash?: string;
  approxCountry?: string;
  visionState?: ClientVisionState;
  visionCommittedInCall?: boolean;
  isTransitioning?: boolean;
  matchRetryTimer?: ReturnType<typeof setInterval>;
  messageTimestamps?: number[];
}

interface SavedQueuePref {
  preferences: MatchPreferences;
  vision?: ClientVisionState;
  isVideo: boolean;
}

const SIGNAL_TYPE_MAP: Record<'offer' | 'answer' | 'ice-candidate' | 'end', SignalType> = {
  offer: SignalType.OFFER,
  answer: SignalType.ANSWER,
  'ice-candidate': SignalType.ICE_CANDIDATE,
  end: SignalType.END,
};

const activeVideoPeers = new Map<string, { user1Id: string; user2Id: string }>();

async function requeuePartnerAutomatically(
  ws: AuthenticatedWebSocket,
  userId: string,
  reason: 'partner_skipped' | 'partner_disconnected',
  matchingService: MatchingService,
  savedPreferences: Map<string, SavedQueuePref>,
  activeConnections: Map<string, AuthenticatedWebSocket>,
  pubsub: PubSubService
) {
  if (ws.readyState !== WebSocket.OPEN || ws.activeSessionId || ws.isTransitioning) {
    return;
  }

  ws.isTransitioning = true;
  try {
    const pref = savedPreferences.get(userId) ?? {
      preferences: {},
      isVideo: ws.activeMode === 'video',
    };
    const sanitized = await matchingService.joinQueue(userId, pref.preferences, pref.isVideo, pref.vision ?? ws.visionState);
    if (ws.readyState !== WebSocket.OPEN) {
      await matchingService.leaveQueue(userId);
      return;
    }
    ws.activeMode = pref.isVideo ? 'video' : 'text';
    send(ws, {
      type: 'QUEUE_JOINED',
      queueType: pref.isVideo ? 'video' : 'text',
      reason,
    });
    await attemptMatch(ws, userId, sanitized, pref.isVideo, matchingService, activeConnections, pubsub);
  } catch (err) {
    logger.warn({ err, userId }, 'Auto-requeue after partner skip/disconnect skipped');
  } finally {
    ws.isTransitioning = false;
  }
}

function setupPubSubListeners(
  pubsub: PubSubService,
  matchingService: MatchingService,
  activeConnections: Map<string, AuthenticatedWebSocket>,
  savedPreferences: Map<string, SavedQueuePref>
) {
  void pubsub.subscribe(PUBSUB_CHANNELS.MATCH_FOUND, (payload) => {
    const data = payload as {
      sessionId: string;
      targetUserId: string;
      callerId?: string;
      partner: ServerMessage & { type: 'MATCH_FOUND' };
      isVideo: boolean;
      isInitiator: boolean;
    } & { partnerProfile: Extract<ServerMessage, { type: 'MATCH_FOUND' }>['partner'] };

    if (data.isVideo && data.callerId) {
      activeVideoPeers.set(data.sessionId, {
        user1Id: data.callerId,
        user2Id: data.targetUserId,
      });
    }

    const ws = activeConnections.get(data.targetUserId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      if (ws.activeSessionId === data.sessionId) return;
      clearMatchRetryTimer(ws);
      ws.activeSessionId = data.sessionId;
      ws.activeMode = data.isVideo ? 'video' : 'text';
      send(ws, {
        type: 'MATCH_FOUND',
        sessionId: data.sessionId,
        partner: data.partnerProfile,
        isVideo: data.isVideo,
        isInitiator: data.isInitiator,
      });
    }
  });

  void pubsub.subscribe(PUBSUB_CHANNELS.TEXT_MESSAGE, (payload) => {
    const data = payload as {
      sessionId: string;
      recipientId: string;
      message: { id: string; senderId: string; content: string; createdAt: string };
    };
    const ws = activeConnections.get(data.recipientId);
    if (ws && ws.activeSessionId === data.sessionId) {
      send(ws, {
        type: 'TEXT_MESSAGE',
        sessionId: data.sessionId,
        message: data.message,
      });
    }
  });

  void pubsub.subscribe(PUBSUB_CHANNELS.VIDEO_SIGNAL, (payload) => {
    const data = payload as {
      sessionId: string;
      recipientId: string;
      fromUserId: string;
      signal: { type: 'offer' | 'answer' | 'ice-candidate' | 'end'; payload: unknown };
    };
    const ws = activeConnections.get(data.recipientId);
    if (ws && ws.activeSessionId === data.sessionId) {
      send(ws, {
        type: 'VIDEO_SIGNAL',
        sessionId: data.sessionId,
        fromUserId: data.fromUserId,
        signal: data.signal,
      });
    }
  });

  void pubsub.subscribe(PUBSUB_CHANNELS.SESSION_END, (payload) => {
    const data = payload as { sessionId: string; recipientId: string };
    activeVideoPeers.delete(data.sessionId);
    const ws = activeConnections.get(data.recipientId);
    if (ws && ws.activeSessionId === data.sessionId) {
      clearMatchRetryTimer(ws);
      ws.activeSessionId = undefined;
      send(ws, {
        type: 'SESSION_ENDED',
        sessionId: data.sessionId,
      });
    }
  });

  void pubsub.subscribe(PUBSUB_CHANNELS.PARTNER_DISCONNECTED, (payload) => {
    const data = payload as {
      sessionId: string;
      recipientId: string;
      reason?: 'next' | 'disconnect';
      requeue?: boolean;
    };
    activeVideoPeers.delete(data.sessionId);
    const ws = activeConnections.get(data.recipientId);
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    // Ignore stale disconnects if partner already clicked NEXT or ended the session locally
    if (ws.activeSessionId !== data.sessionId) {
      return;
    }

    clearMatchRetryTimer(ws);
    ws.activeSessionId = undefined;
    send(ws, {
      type: 'PARTNER_DISCONNECTED',
      sessionId: data.sessionId,
      reason: data.reason,
      requeued: Boolean(data.requeue),
    });

    if (data.requeue) {
      void requeuePartnerAutomatically(
        ws,
        data.recipientId,
        data.reason === 'next' ? 'partner_skipped' : 'partner_disconnected',
        matchingService,
        savedPreferences,
        activeConnections,
        pubsub
      );
    }
  });

  void pubsub.subscribe(PUBSUB_CHANNELS.TYPING, (payload) => {
    const data = payload as { sessionId: string; recipientId: string; isTyping: boolean };
    const ws = activeConnections.get(data.recipientId);
    if (ws && ws.activeSessionId === data.sessionId) {
      send(ws, {
        type: 'PARTNER_TYPING',
        sessionId: data.sessionId,
        isTyping: Boolean(data.isTyping),
      });
    }
  });
}

export function setupWebSocket(app: FastifyInstance) {
  const matchingService = new MatchingService(app.redis, app.prisma);
  const pubsub = app.pubsub;

  const activeConnections = new Map<string, AuthenticatedWebSocket>();
  const presenceConnections = new Map<string, WebSocket>();
  const savedPreferences = new Map<string, SavedQueuePref>();

  const computeOnlineCount = (): number => {
    const uniqueClients = new Set<string>(presenceConnections.keys());
    for (const [userId, ws] of activeConnections.entries()) {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        uniqueClients.add(ws.presenceId || userId);
      }
    }
    return uniqueClients.size;
  };

  const broadcastOnlineCount = () => {
    const count = computeOnlineCount();
    const payload = JSON.stringify({ type: 'ONLINE_COUNT', count } satisfies ServerMessage);

    for (const client of presenceConnections.values()) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
    for (const client of activeConnections.values()) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  };

  if (!app.hasDecorator('getOnlineCount')) {
    app.decorate('getOnlineCount', computeOnlineCount);
  }

  setupPubSubListeners(pubsub, matchingService, activeConnections, savedPreferences);

  app.register(async function wsRoutes(fastify) {
    // Public lightweight WebSocket stream for instant online user counter updates
    fastify.get('/ws/presence', { websocket: true }, (connection: WebSocket, request: FastifyRequest) => {
      if (!isOriginAllowed(request.headers.origin)) {
        logger.warn({ origin: request.headers.origin }, 'Rejected disallowed WebSocket origin (/ws/presence)');
        connection.close(4003, 'Origin not allowed');
        return;
      }

      const rawClientId = (request.query as { clientId?: string })?.clientId;
      const clientId =
        rawClientId && /^[a-zA-Z0-9_-]{4,80}$/.test(rawClientId)
          ? rawClientId
          : crypto.randomUUID();

      const previous = presenceConnections.get(clientId);
      if (previous && previous !== connection && previous.readyState === WebSocket.OPEN) {
        previous.close(4009, 'Superseded by reconnected presence stream');
      }

      presenceConnections.set(clientId, connection);
      broadcastOnlineCount();

      connection.on('message', (data: Buffer) => {
        try {
          const msg = JSON.parse(data.toString()) as { type?: string };
          if (msg?.type === 'REQUEST_ONLINE_COUNT' || msg?.type === 'HEARTBEAT') {
            if (connection.readyState === WebSocket.OPEN) {
              connection.send(
                JSON.stringify({ type: 'ONLINE_COUNT', count: computeOnlineCount() } satisfies ServerMessage)
              );
            }
          }
        } catch {
          // Ignore malformed ping payloads on read-only presence socket
        }
      });

      const presencePing = setInterval(() => {
        if (connection.readyState === WebSocket.OPEN) {
          connection.send(JSON.stringify({ type: 'HEARTBEAT_ACK' } satisfies ServerMessage));
        } else {
          clearInterval(presencePing);
        }
      }, 30000);

      const cleanup = () => {
        clearInterval(presencePing);
        if (presenceConnections.get(clientId) === connection) {
          presenceConnections.delete(clientId);
          broadcastOnlineCount();
        }
      };

      connection.on('close', cleanup);
      connection.on('error', cleanup);
    });

    fastify.get('/ws', { websocket: true }, async (connection: AuthenticatedWebSocket, request: FastifyRequest) => {
      if (!isOriginAllowed(request.headers.origin)) {
        logger.warn({ origin: request.headers.origin }, 'Rejected disallowed WebSocket origin (/ws)');
        connection.close(4003, 'Origin not allowed');
        return;
      }

      const queryParams = request.query as { token?: string; presenceId?: string };
      const rawPresenceId = queryParams?.presenceId;
      if (rawPresenceId && /^[a-zA-Z0-9_-]{4,80}$/.test(rawPresenceId)) {
        connection.presenceId = rawPresenceId;
      }
      const earlyFrames: Buffer[] = [];
      let isReady = false;
      let isClosed = false;

      const processFrame = async (data: Buffer) => {
        try {
          const raw = JSON.parse(data.toString()) as { type?: unknown };
          const parsed = ClientMessage.safeParse(raw);
          if (!parsed.success) {
            const rawType = typeof raw?.type === 'string' ? raw.type : 'unknown';
            logger.warn(
              {
                userId: connection.userId,
                rawType,
                issues: parsed.error.issues.map((issue) => ({
                  path: issue.path.join('.'),
                  code: issue.code,
                  message: issue.message,
                })),
              },
              'Rejected WebSocket message payload'
            );

            // Never interrupt active calls with error banners on background/telemetry events
            const silentTelemetryTypes = new Set([
              'UPDATE_VISION_STATE',
              'HEARTBEAT',
              'TYPING_START',
              'TYPING_STOP',
              'REQUEST_ONLINE_COUNT',
            ]);
            if (!silentTelemetryTypes.has(rawType)) {
              send(connection, {
                type: 'ERROR',
                code: 'INVALID_MESSAGE',
                message: `Malformed ${rawType} frame ignored`,
              });
            }
            return;
          }
          await handleMessage(
            connection,
            parsed.data,
            fastify,
            matchingService,
            savedPreferences,
            activeConnections,
            pubsub
          );
        } catch (err) {
          logger.warn({ err, userId: connection.userId }, 'Failed to parse WebSocket JSON frame');
        }
      };

      // Attach listeners synchronously before any await so early client frames are never lost
      connection.on('message', (data: Buffer) => {
        if (!isReady) {
          if (earlyFrames.length < 20) earlyFrames.push(data);
          return;
        }
        void processFrame(data);
      });

      connection.on('close', () => {
        isClosed = true;
      });

      const queryData = request.query as { token?: string; presenceId?: string; lang?: string };
      const bearerHeader = request.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
      const token =
        queryData?.token ||
        bearerHeader ||
        request.cookies?.accessToken;

      try {
        let user: {
          id: string;
          email: string;
          username: string;
          isActive: boolean;
          isSuspended: boolean;
          isAdult: boolean;
          onboardingCompleted: boolean;
          role: UserRole;
        } | null = null;
        let decoded: JwtPayload | null = null;

        if (token) {
          try {
            const verified = jwt.verify(token, config.JWT_SECRET) as JwtPayload;
            const found = await fastify.prisma.user.findUnique({
              where: { id: verified.sub },
              select: {
                id: true,
                email: true,
                username: true,
                isActive: true,
                isSuspended: true,
                isAdult: true,
                onboardingCompleted: true,
                role: true,
              },
            });

            if (isClosed) return;

            if (found && (!found.isActive || found.isSuspended)) {
              connection.close(4002, 'Account disabled or suspended');
              return;
            }

            if (found && found.isAdult && found.onboardingCompleted) {
              user = found;
              decoded = verified;
            }
          } catch {
            // Fall through to zero-auth anonymous visitor session when token is expired or invalid
          }
        }

        let guestToken: string | undefined;
        if (!user || !decoded) {
          if (config.NODE_ENV === 'production' && config.CLOUDFLARE_TURNSTILE_SECRET_KEY?.trim()) {
            connection.close(4001, 'Human verification required');
            return;
          }

          const anonCode = crypto.randomBytes(4).toString('hex');
          const safeLang =
            queryData?.lang && /^[a-zA-Z]{2,5}$/.test(queryData.lang) ? queryData.lang : 'en';
          user = await fastify.prisma.user.create({
            data: {
              email: `anon_${anonCode}@guest.randomvibz.local`,
              username: `guest_${anonCode}`,
              displayName: 'Stranger',
              isAdult: true,
              onboardingCompleted: true,
              termsAcceptedAt: new Date(),
              language: safeLang,
              status: UserStatus.ONLINE,
            },
            select: {
              id: true,
              email: true,
              username: true,
              isActive: true,
              isSuspended: true,
              isAdult: true,
              onboardingCompleted: true,
              role: true,
            },
          });

          if (isClosed) return;

          decoded = {
            sub: user.id,
            email: user.email,
            username: user.username,
            role: user.role,
          };
          guestToken = generateAccessToken(user, '24h');
        } else if (user.email.endsWith('@guest.randomvibz.local')) {
          guestToken = generateAccessToken(user, '24h');
        }

        // Replace any prior active tab/socket for the same user cleanly to prevent simultaneous multi-session conflicts
        const existingSocket = activeConnections.get(user.id);
        if (existingSocket && existingSocket !== connection && existingSocket.readyState === WebSocket.OPEN) {
          send(existingSocket, {
            type: 'ERROR',
            code: 'SESSION_REPLACED',
            message: 'Another active tab opened a session for this account.',
          });
          existingSocket.close(4009, 'Replaced by newer session');
        }

        connection.userId = user.id;
        connection.user = { ...decoded, role: user.role };
        connection.clientIpHash = hashIpAddress(request.ip) ?? undefined;
        activeConnections.set(user.id, connection);

        // Derive approximate country server-side from IP without ever exposing the IP address
        const approxGeo = await resolveGeoFromRequest(request).catch(() => null);
        if (approxGeo?.countryCode) {
          connection.approxCountry = approxGeo.countryCode;
        }

        await fastify.prisma.user.update({
          where: { id: user.id },
          data: {
            status: UserStatus.ONLINE,
            lastActiveAt: new Date(),
            ...(approxGeo?.countryCode && user.email.endsWith('@guest.randomvibz.local')
              ? { country: approxGeo.countryCode }
              : {}),
          },
        });

        if (isClosed) return;

        isReady = true;
        send(connection, { type: 'HEARTBEAT_ACK', selfUserId: user.id, ...(guestToken ? { guestToken } : {}) });
        broadcastOnlineCount();

        for (const frame of earlyFrames.splice(0)) {
          await processFrame(frame);
        }

        const heartbeatInterval = setInterval(() => {
          if (connection.readyState === WebSocket.OPEN) {
            send(connection, { type: 'HEARTBEAT_ACK' });
          } else {
            clearInterval(heartbeatInterval);
          }
        }, 30000);

        connection.on('close', async () => {
          clearInterval(heartbeatInterval);
          clearMatchRetryTimer(connection);
          const boundUserId = connection.userId || user.id;
          if (activeConnections.get(boundUserId) === connection) {
            activeConnections.delete(boundUserId);
            broadcastOnlineCount();
            await handleDisconnect(
              connection,
              fastify,
              matchingService,
              savedPreferences,
              pubsub
            );
          }
        });

        connection.on('error', (err: Error) => {
          logger.error({ err, userId: connection.userId }, 'WebSocket connection error');
        });
      } catch (err) {
        logger.error({ err }, 'WebSocket connection setup failed');
        connection.close(4000, 'Connection failed');
      }
    });
  });

  logger.info('✅ WebSocket signaling & chat handler registered');
}

async function handleMessage(
  ws: AuthenticatedWebSocket,
  message: ClientMessage,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  savedPreferences: Map<string, SavedQueuePref>,
  activeConnections: Map<string, AuthenticatedWebSocket>,
  pubsub: PubSubService
) {
  switch (message.type) {
    case 'AUTH': {
      // Allow re-binding or verifying an unqueued socket via its first AUTH message (mobile fallback)
      if (ws.activeSessionId) break;
      try {
        const verified = jwt.verify(message.token, config.JWT_SECRET) as JwtPayload;
        const found = await fastify.prisma.user.findUnique({
          where: { id: verified.sub },
          select: {
            id: true,
            email: true,
            username: true,
            isActive: true,
            isSuspended: true,
            isAdult: true,
            onboardingCompleted: true,
            role: true,
          },
        });
        if (found && found.isActive && !found.isSuspended && found.isAdult && found.onboardingCompleted) {
          if (ws.userId && ws.userId !== found.id && activeConnections.get(ws.userId) === ws) {
            activeConnections.delete(ws.userId);
          }
          ws.userId = found.id;
          ws.user = { ...verified, role: found.role };
          activeConnections.set(found.id, ws);
          send(ws, { type: 'HEARTBEAT_ACK', selfUserId: found.id });
        }
      } catch {
        // Ignore expired AUTH ticket and remain on the active guest identity
      }
      break;
    }

    case 'JOIN_TEXT_QUEUE':
      await handleJoinQueue(ws, message.preferences, false, undefined, fastify, matchingService, savedPreferences, activeConnections, pubsub);
      break;

    case 'JOIN_VIDEO_QUEUE':
      await handleJoinQueue(ws, message.preferences, true, message.vision, fastify, matchingService, savedPreferences, activeConnections, pubsub);
      break;

    case 'UPDATE_VISION_STATE': {
      const userId = ws.userId;
      if (!userId) break;
      const visionRate = await consumeRateLimit({
        redis: fastify.redis,
        key: `ws_vision:${userId}`,
        max: 20,
        windowSeconds: 60,
      });
      if (!visionRate.allowed) {
        send(ws, {
          type: 'ERROR',
          code: 'RATE_LIMITED',
          message: 'Too many camera verification updates.',
        });
        break;
      }

      const incomingFaceVisible = message.vision?.faceVisible ?? message.faceVisible ?? false;
      const incomingGender = message.vision?.estimatedGender ?? message.estimatedGender ?? 'unknown';
      const incomingConfidence = message.vision?.confidence ?? message.confidence ?? 0;

      // Reject impossible gender classification flips while an active session is already in progress
      if (
        ws.activeSessionId &&
        ws.visionCommittedInCall &&
        ws.visionState &&
        ws.visionState.estimatedGender !== 'unknown' &&
        incomingGender !== 'unknown' &&
        incomingGender !== ws.visionState.estimatedGender
      ) {
        send(ws, {
          type: 'ERROR',
          code: 'INVALID_VISION_TOGGLE',
          message: 'Classification cannot be toggled mid-call.',
        });
        break;
      }

      const nextVision: ClientVisionState = {
        faceVisible: incomingFaceVisible,
        estimatedGender: incomingGender,
        confidence: incomingConfidence,
      };
      ws.visionState = nextVision;
      if (ws.activeSessionId && nextVision.estimatedGender !== 'unknown') {
        ws.visionCommittedInCall = true;
      }
      const saved = savedPreferences.get(userId);
      if (saved) {
        saved.vision = nextVision;
      }
      await matchingService.updateQueueVisionState(userId, nextVision);
      break;
    }

    case 'LEAVE_QUEUE':
      clearMatchRetryTimer(ws);
      await matchingService.leaveQueue(ws.userId!);
      send(ws, { type: 'SESSION_ENDED', sessionId: '' });
      break;

    case 'TEXT_MESSAGE':
      await handleTextMessage(ws, message, fastify, pubsub);
      break;

    case 'TYPING_START':
      await handleTypingEvent(ws, message.sessionId, true, fastify, pubsub);
      break;

    case 'TYPING_STOP':
      await handleTypingEvent(ws, message.sessionId, false, fastify, pubsub);
      break;

    case 'NEXT_USER':
      await handleNextUser(
        ws,
        message.sessionId ?? '',
        message.preferences,
        message.vision,
        fastify,
        matchingService,
        savedPreferences,
        activeConnections,
        pubsub
      );
      break;

    case 'END_SESSION': {
      clearMatchRetryTimer(ws);
      const targetSession = ws.activeSessionId || message.sessionId;
      ws.activeSessionId = undefined;
      ws.visionCommittedInCall = false;
      await matchingService.leaveQueue(ws.userId!);
      if (targetSession) {
        await endSessionAndNotify(targetSession, ws.userId!, 'ended', fastify, matchingService, pubsub);
      }
      send(ws, { type: 'SESSION_ENDED', sessionId: targetSession || message.sessionId });
      break;
    }

    case 'VIDEO_SIGNAL':
      await handleVideoSignal(ws, message, fastify, activeConnections, pubsub);
      break;

    case 'REPORT_USER':
      await handleReportUser(ws, message, fastify, matchingService, activeConnections, pubsub);
      break;

    case 'BLOCK_USER':
      await handleBlockUser(ws, message, fastify, matchingService, pubsub);
      break;

    case 'HEARTBEAT':
      send(ws, { type: 'HEARTBEAT_ACK' });
      break;

    case 'REQUEST_ONLINE_COUNT':
      send(ws, { type: 'ONLINE_COUNT', count: fastify.getOnlineCount ? fastify.getOnlineCount() : 1 });
      break;
  }
}

async function handleJoinQueue(
  ws: AuthenticatedWebSocket,
  preferences: MatchPreferences | undefined,
  isVideo: boolean,
  vision: ClientVisionState | undefined,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  savedPreferences: Map<string, SavedQueuePref>,
  activeConnections: Map<string, AuthenticatedWebSocket>,
  pubsub: PubSubService
) {
  const userId = ws.userId!;

  if (await isUserTempBanned(fastify.redis, userId, ws.clientIpHash)) {
    send(ws, {
      type: 'ERROR',
      code: 'USER_TEMP_BANNED',
      message: 'Your access is temporarily restricted due to community safety reports.',
    });
    return;
  }

  const effectiveVision = vision ?? ws.visionState;
  if (isVideo && (!effectiveVision || effectiveVision.faceVisible !== true)) {
    send(ws, {
      type: 'ERROR',
      code: 'NO_FACE_VISIBLE',
      message: "We can't see your face. Face the camera in good light before starting video chat.",
    });
    return;
  }

  if (effectiveVision) {
    ws.visionState = effectiveVision;
  }

  const queueRate = await consumeRateLimit({
    redis: fastify.redis,
    key: `ws_queue:${userId}`,
    max: 30,
    windowSeconds: 60,
  });
  if (!queueRate.allowed) {
    send(ws, {
      type: 'ERROR',
      code: 'RATE_LIMITED',
      message: 'Please wait a moment before joining the matchmaking queue again.',
    });
    return;
  }

  try {
    // End stale active session on reconnect/requeue attempt cleanly if needed
    const existingSession = await fastify.redis.get(`user:active:${userId}`);
    if (existingSession && existingSession !== 'none' && existingSession !== 'queued') {
      send(ws, { type: 'ERROR', code: 'ALREADY_IN_SESSION', message: 'Leave your active chat before joining the queue' });
      return;
    }

    clearMatchRetryTimer(ws);
    const sanitized = await matchingService.joinQueue(userId, preferences || {}, isVideo, effectiveVision);
    savedPreferences.set(userId, { preferences: sanitized, vision: effectiveVision, isVideo });
    ws.activeMode = isVideo ? 'video' : 'text';
    ws.visionCommittedInCall = false;

    send(ws, {
      type: 'QUEUE_JOINED',
      queueType: isVideo ? 'video' : 'text',
      reason: 'initial',
    });

    await attemptMatch(ws, userId, sanitized, isVideo, matchingService, activeConnections, pubsub);
  } catch (err) {
    const code = err instanceof Error ? err.message : 'QUEUE_ERROR';
    if (code === 'USER_ALREADY_IN_SESSION') {
      send(ws, { type: 'ERROR', code: 'ALREADY_IN_SESSION', message: 'You are already in an active session' });
    } else if (code === 'USER_TEMP_BANNED') {
      send(ws, {
        type: 'ERROR',
        code: 'USER_TEMP_BANNED',
        message: 'Your session is temporarily restricted due to safety reports.',
      });
    } else if (code === 'GIRLS_ONLY_NOT_ELIGIBLE') {
      send(ws, {
        type: 'ERROR',
        code: 'GIRLS_ONLY_NOT_ELIGIBLE',
        message: 'Girls-Only matching requires an active membership and verified eligibility in Profile Settings',
      });
    } else {
      logger.error({ err, userId }, 'Failed to join matching queue');
      send(ws, { type: 'ERROR', code: 'QUEUE_ERROR', message: 'Unable to enter matching queue' });
    }
  }
}

async function deliverMatchToPeers(
  callerWs: AuthenticatedWebSocket,
  userId: string,
  match: NonNullable<Awaited<ReturnType<MatchingService['findMatch']>>>,
  isVideo: boolean,
  activeConnections: Map<string, AuthenticatedWebSocket>,
  pubsub: PubSubService
) {
  if (isVideo) {
    activeVideoPeers.set(match.sessionId, {
      user1Id: userId,
      user2Id: match.partnerId,
    });
  }

  // Deliver MATCH_FOUND to the partner first (synchronously when on the same instance)
  // so `partnerWs.activeSessionId` is guaranteed set before the initiator sends SDP offer/ICE.
  const localPartnerWs = activeConnections.get(match.partnerId);
  if (localPartnerWs && localPartnerWs.readyState === WebSocket.OPEN) {
    clearMatchRetryTimer(localPartnerWs);
    localPartnerWs.activeSessionId = match.sessionId;
    localPartnerWs.activeMode = isVideo ? 'video' : 'text';
    send(localPartnerWs, {
      type: 'MATCH_FOUND',
      sessionId: match.sessionId,
      partner: match.callerProfile,
      isVideo,
      isInitiator: false,
    });
  } else {
    await pubsub.publish(PUBSUB_CHANNELS.MATCH_FOUND, {
      sessionId: match.sessionId,
      targetUserId: match.partnerId,
      callerId: userId,
      partnerProfile: match.callerProfile,
      isVideo,
      isInitiator: false,
    });
  }

  callerWs.activeSessionId = match.sessionId;
  callerWs.activeMode = isVideo ? 'video' : 'text';
  send(callerWs, {
    type: 'MATCH_FOUND',
    sessionId: match.sessionId,
    partner: match.partnerProfile,
    isVideo,
    isInitiator: true,
  });
}

async function attemptMatch(
  callerWs: AuthenticatedWebSocket,
  userId: string,
  preferences: MatchPreferences,
  isVideo: boolean,
  matchingService: MatchingService,
  activeConnections: Map<string, AuthenticatedWebSocket>,
  pubsub: PubSubService
) {
  const match = await matchingService.findMatch(userId, preferences, isVideo);
  if (!match) {
    startMatchRetryTimer(callerWs, userId, preferences, isVideo, matchingService, activeConnections, pubsub);
    return;
  }

  clearMatchRetryTimer(callerWs);
  await deliverMatchToPeers(callerWs, userId, match, isVideo, activeConnections, pubsub);
}

function clearMatchRetryTimer(ws: AuthenticatedWebSocket) {
  if (ws.matchRetryTimer) {
    clearInterval(ws.matchRetryTimer);
    ws.matchRetryTimer = undefined;
  }
}

function startMatchRetryTimer(
  ws: AuthenticatedWebSocket,
  userId: string,
  preferences: MatchPreferences,
  isVideo: boolean,
  matchingService: MatchingService,
  activeConnections: Map<string, AuthenticatedWebSocket>,
  pubsub: PubSubService
) {
  if (ws.matchRetryTimer) return;
  ws.matchRetryTimer = setInterval(async () => {
    if (ws.readyState !== WebSocket.OPEN || ws.activeSessionId || ws.isTransitioning) {
      clearMatchRetryTimer(ws);
      return;
    }
    try {
      const stillQueued = await matchingService.isInQueue(userId);
      if (!stillQueued) {
        clearMatchRetryTimer(ws);
        return;
      }
      const match = await matchingService.findMatch(userId, preferences, isVideo);
      if (!match) return;

      clearMatchRetryTimer(ws);
      await deliverMatchToPeers(ws, userId, match, isVideo, activeConnections, pubsub);
    } catch (err) {
      logger.debug({ err, userId }, 'Match sweep tick skipped cleanly');
    }
  }, 2000);
}

async function handleTypingEvent(
  ws: AuthenticatedWebSocket,
  sessionId: string,
  isTyping: boolean,
  fastify: FastifyInstance,
  pubsub: PubSubService
) {
  const userId = ws.userId;
  if (!userId || !sessionId || ws.activeSessionId !== sessionId) return;

  const textSession = await fastify.prisma.textSession.findUnique({
    where: { id: sessionId },
    select: { user1Id: true, user2Id: true, status: true },
  });

  if (textSession && textSession.status === SessionStatus.ACTIVE) {
    if (textSession.user1Id !== userId && textSession.user2Id !== userId) return;
    const partnerId = textSession.user1Id === userId ? textSession.user2Id : textSession.user1Id;
    await pubsub.publish(PUBSUB_CHANNELS.TYPING, { sessionId, recipientId: partnerId, isTyping });
    return;
  }

  const videoSession = await fastify.prisma.videoSession.findUnique({
    where: { id: sessionId },
    select: { user1Id: true, user2Id: true, status: true },
  });

  if (videoSession && videoSession.status !== SessionStatus.ENDED) {
    if (videoSession.user1Id !== userId && videoSession.user2Id !== userId) return;
    const partnerId = videoSession.user1Id === userId ? videoSession.user2Id : videoSession.user1Id;
    await pubsub.publish(PUBSUB_CHANNELS.TYPING, { sessionId, recipientId: partnerId, isTyping });
  }
}

async function handleTextMessage(
  ws: AuthenticatedWebSocket,
  message: Extract<ClientMessage, { type: 'TEXT_MESSAGE' }>,
  fastify: FastifyInstance,
  pubsub: PubSubService
) {
  const userId = ws.userId!;
  if (!ws.activeSessionId || ws.activeSessionId !== message.sessionId) {
    return;
  }
  const now = Date.now();
  const recent = (ws.messageTimestamps ?? []).filter((ts) => now - ts < 10_000);
  if (recent.length >= 20) {
    send(ws, {
      type: 'ERROR',
      code: 'RATE_LIMITED',
      message: 'You are sending messages too quickly. Please pause briefly.',
    });
    return;
  }
  recent.push(now);
  ws.messageTimestamps = recent;

  const trimmed = sanitizeChatText(message.content);
  if (!trimmed) return;

  const modDecision = moderateChatMessage(trimmed);
  if (!modDecision.allowed) {
    const strikeResult = await recordModerationStrike(
      fastify.redis,
      userId,
      ws.clientIpHash,
      modDecision.severity ?? 'warning'
    );
    send(ws, {
      type: 'ERROR',
      code: strikeResult.tempBanned ? 'USER_TEMP_BANNED' : 'CHAT_MODERATION_WARNING',
      message:
        modDecision.reason ||
        'Message violates RandomVibz Community Rules (no hate speech, harassment, or explicit solicitation).',
    });
    return;
  }

  // Check active TextSession first, then active VideoSession (supports side-by-side chat during video calls)
  const textSession = await fastify.prisma.textSession.findUnique({
    where: { id: message.sessionId },
    select: { user1Id: true, user2Id: true, status: true },
  });

  if (textSession) {
    if (textSession.status !== SessionStatus.ACTIVE) {
      send(ws, { type: 'ERROR', code: 'SESSION_NOT_FOUND', message: 'Chat session is not active' });
      return;
    }
    if (textSession.user1Id !== userId && textSession.user2Id !== userId) {
      send(ws, { type: 'ERROR', code: 'FORBIDDEN', message: 'Not a participant in this chat' });
      return;
    }

    const saved = await fastify.prisma.textMessage.create({
      data: {
        sessionId: message.sessionId,
        senderId: userId,
        content: trimmed,
      },
      select: { id: true, senderId: true, content: true, createdAt: true },
    });

    const payloadMessage = {
      id: saved.id,
      senderId: saved.senderId,
      content: saved.content,
      createdAt: saved.createdAt.toISOString(),
    };

    const partnerId = textSession.user1Id === userId ? textSession.user2Id : textSession.user1Id;
    send(ws, { type: 'TEXT_MESSAGE', sessionId: message.sessionId, message: payloadMessage });
    await pubsub.publish(PUBSUB_CHANNELS.TEXT_MESSAGE, {
      sessionId: message.sessionId,
      recipientId: partnerId,
      message: payloadMessage,
    });
    return;
  }

  const videoSession = await fastify.prisma.videoSession.findUnique({
    where: { id: message.sessionId },
    select: { user1Id: true, user2Id: true, status: true },
  });

  if (!videoSession || videoSession.status === SessionStatus.ENDED) {
    send(ws, { type: 'ERROR', code: 'SESSION_NOT_FOUND', message: 'Session is not active' });
    return;
  }
  if (videoSession.user1Id !== userId && videoSession.user2Id !== userId) {
    send(ws, { type: 'ERROR', code: 'FORBIDDEN', message: 'Not a participant in this session' });
    return;
  }

  const transientMsg = {
    id: crypto.randomUUID(),
    senderId: userId,
    content: trimmed,
    createdAt: new Date().toISOString(),
  };

  const partnerId = videoSession.user1Id === userId ? videoSession.user2Id : videoSession.user1Id;
  send(ws, { type: 'TEXT_MESSAGE', sessionId: message.sessionId, message: transientMsg });
  await pubsub.publish(PUBSUB_CHANNELS.TEXT_MESSAGE, {
    sessionId: message.sessionId,
    recipientId: partnerId,
    message: transientMsg,
  });
}

async function handleNextUser(
  ws: AuthenticatedWebSocket,
  sessionId: string,
  nextPreferences: MatchPreferences | undefined,
  nextVision: ClientVisionState | undefined,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  savedPreferences: Map<string, SavedQueuePref>,
  activeConnections: Map<string, AuthenticatedWebSocket>,
  pubsub: PubSubService
) {
  if (ws.isTransitioning) return;
  ws.isTransitioning = true;

  const userId = ws.userId!;
  clearMatchRetryTimer(ws);

  const targetSession = ws.activeSessionId || sessionId;
  // Clear synchronously before async DB/Redis work so stale signals/disconnects for targetSession drop immediately
  ws.activeSessionId = undefined;
  ws.visionCommittedInCall = false;

  const priorPref = savedPreferences.get(userId);
  const currentLang = priorPref?.preferences?.language;
  const resolvedPreferences = nextPreferences ?? priorPref?.preferences ?? {};
  const isVideo = priorPref ? priorPref.isVideo : ws.activeMode === 'video';
  const effectiveVision = nextVision ?? priorPref?.vision ?? ws.visionState;
  if (nextVision) {
    ws.visionState = nextVision;
  }

  let notifyPartnerId: string | null = null;
  try {
    if (targetSession) {
      notifyPartnerId = await endSessionOnly(
        targetSession,
        userId,
        true,
        fastify,
        matchingService,
        currentLang
      );
    }

    if (isVideo && (!effectiveVision || effectiveVision.faceVisible !== true)) {
      send(ws, {
        type: 'ERROR',
        code: 'NO_FACE_VISIBLE',
        message: "We can't see your face. Face the camera in good light to continue matching.",
      });
      return;
    }

    const sanitized = await matchingService.joinQueue(userId, resolvedPreferences, isVideo, effectiveVision);
    savedPreferences.set(userId, { preferences: sanitized, vision: effectiveVision, isVideo });
    ws.activeMode = isVideo ? 'video' : 'text';
    send(ws, {
      type: 'QUEUE_JOINED',
      queueType: isVideo ? 'video' : 'text',
      reason: 'next',
    });
    await attemptMatch(ws, userId, sanitized, isVideo, matchingService, activeConnections, pubsub);
  } catch (err) {
    logger.error({ err, userId }, 'Failed to re-enter queue after Next');
    send(ws, { type: 'ERROR', code: 'QUEUE_ERROR', message: 'Unable to find next user right now' });
  } finally {
    if (notifyPartnerId && targetSession) {
      await pubsub
        .publish(PUBSUB_CHANNELS.PARTNER_DISCONNECTED, {
          sessionId: targetSession,
          recipientId: notifyPartnerId,
          reason: 'next',
          requeue: true,
        })
        .catch(() => {});
    }
    ws.isTransitioning = false;
  }
}

async function endSessionOnly(
  sessionId: string,
  userId: string,
  markSkip: boolean,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  skipLanguage?: string
): Promise<string | null> {
  if (!sessionId) return null;

  const videoSession = await fastify.prisma.videoSession.findUnique({
    where: { id: sessionId },
    select: { user1Id: true, user2Id: true, status: true },
  });

  const textSession = !videoSession
    ? await fastify.prisma.textSession.findUnique({
        where: { id: sessionId },
        select: { user1Id: true, user2Id: true, status: true },
      })
    : null;

  const session = videoSession || textSession;
  if (!session) return null;
  if (session.user1Id !== userId && session.user2Id !== userId) return null;

  activeVideoPeers.delete(sessionId);
  const partnerId = await matchingService.endSession(sessionId, Boolean(videoSession), userId);
  if (!partnerId) return null;

  if (markSkip) {
    await matchingService.markSkippedPair(userId, partnerId, skipLanguage);
  }

  return partnerId;
}

async function endSessionAndNotify(
  sessionId: string,
  userId: string,
  reason: 'next' | 'disconnect' | 'ended',
  fastify: FastifyInstance,
  matchingService: MatchingService,
  pubsub: PubSubService
) {
  const partnerId = await endSessionOnly(
    sessionId,
    userId,
    reason === 'next',
    fastify,
    matchingService
  );
  if (!partnerId) return;

  if (reason === 'ended') {
    await pubsub.publish(PUBSUB_CHANNELS.SESSION_END, {
      sessionId,
      recipientId: partnerId,
    });
  } else {
    await pubsub.publish(PUBSUB_CHANNELS.PARTNER_DISCONNECTED, {
      sessionId,
      recipientId: partnerId,
      reason,
      requeue: true,
    });
  }
}

async function handleVideoSignal(
  ws: AuthenticatedWebSocket,
  message: Extract<ClientMessage, { type: 'VIDEO_SIGNAL' }>,
  fastify: FastifyInstance,
  activeConnections: Map<string, AuthenticatedWebSocket>,
  pubsub: PubSubService
) {
  const userId = ws.userId!;
  if (!ws.activeSessionId || ws.activeSessionId !== message.sessionId) {
    return;
  }

  let participants = activeVideoPeers.get(message.sessionId);
  if (!participants) {
    const session = await fastify.prisma.videoSession.findUnique({
      where: { id: message.sessionId },
      select: { user1Id: true, user2Id: true, status: true },
    });

    if (!session || session.status === SessionStatus.ENDED) {
      return;
    }
    participants = { user1Id: session.user1Id, user2Id: session.user2Id };
    activeVideoPeers.set(message.sessionId, participants);
  }

  if (participants.user1Id !== userId && participants.user2Id !== userId) {
    send(ws, { type: 'ERROR', code: 'FORBIDDEN', message: 'Not a participant in this session' });
    return;
  }

  const partnerId = participants.user1Id === userId ? participants.user2Id : participants.user1Id;

  // Relay WebRTC offer / answer / ICE immediately in-memory when both peers share this instance
  const localPartnerWs = activeConnections.get(partnerId);
  if (localPartnerWs && localPartnerWs.readyState === WebSocket.OPEN && localPartnerWs.activeSessionId === message.sessionId) {
    send(localPartnerWs, {
      type: 'VIDEO_SIGNAL',
      sessionId: message.sessionId,
      fromUserId: userId,
      signal: message.signal,
    });
  } else {
    await pubsub.publish(PUBSUB_CHANNELS.VIDEO_SIGNAL, {
      sessionId: message.sessionId,
      recipientId: partnerId,
      fromUserId: userId,
      signal: message.signal,
    });
  }

  // Record SDP/session transitions asynchronously so remote DB RTT never stalls ICE gathering
  if (message.signal.type !== 'ice-candidate') {
    const mappedSignalType = SIGNAL_TYPE_MAP[message.signal.type];
    void fastify.prisma.videoSignal
      .create({
        data: {
          sessionId: message.sessionId,
          fromUserId: userId,
          type: mappedSignalType,
          payload: (message.signal.payload ?? {}) as object,
        },
      })
      .catch((err) => logger.warn({ err, sessionId: message.sessionId }, 'Async videoSignal log failed'));

    if (message.signal.type === 'answer') {
      void fastify.prisma.videoSession
        .updateMany({
          where: { id: message.sessionId, status: SessionStatus.CONNECTING },
          data: { status: SessionStatus.ACTIVE, connectedAt: new Date() },
        })
        .catch((err) => logger.warn({ err, sessionId: message.sessionId }, 'Async videoSession active update failed'));
    }
  }
}

async function handleReportUser(
  ws: AuthenticatedWebSocket,
  message: Extract<ClientMessage, { type: 'REPORT_USER' }>,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  activeConnections: Map<string, AuthenticatedWebSocket>,
  pubsub: PubSubService
) {
  const userId = ws.userId!;
  const reportRate = await consumeRateLimit({
    redis: fastify.redis,
    key: `ws_report:${userId}`,
    max: 10,
    windowSeconds: 3600,
  });
  if (!reportRate.allowed) {
    send(ws, {
      type: 'ERROR',
      code: 'RATE_LIMITED',
      message: 'Report limit reached. Please try again later.',
    });
    return;
  }

  if (message.targetId === userId) {
    send(ws, { type: 'ERROR', code: 'SELF_REPORT', message: 'Cannot report yourself' });
    return;
  }

  const reportedSocket = activeConnections.get(message.targetId);
  const reportedIpHash = reportedSocket?.clientIpHash ?? null;

  const report = await fastify.prisma.report.create({
    data: {
      reporterId: userId,
      reportedId: message.targetId,
      reason: message.reason as ReportReason,
      description: message.description,
      ipHash: reportedIpHash || ws.clientIpHash || null,
    },
  });

  const modResult = await evaluateReportThreshold(
    fastify.prisma,
    message.targetId,
    fastify.redis,
    reportedIpHash
  );
  if (modResult.autoSuspended) {
    const endedSessionId = await matchingService.blockUser(userId, message.targetId);
    if (endedSessionId) {
      ws.activeSessionId = undefined;
      await pubsub.publish(PUBSUB_CHANNELS.PARTNER_DISCONNECTED, {
        sessionId: endedSessionId,
        recipientId: message.targetId,
      });
    }
  }

  send(ws, { type: 'USER_REPORTED', reportId: report.id });
}

async function handleBlockUser(
  ws: AuthenticatedWebSocket,
  message: Extract<ClientMessage, { type: 'BLOCK_USER' }>,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  pubsub: PubSubService
) {
  const userId = ws.userId!;
  if (message.targetId === userId) {
    send(ws, { type: 'ERROR', code: 'SELF_BLOCK', message: 'Cannot block yourself' });
    return;
  }

  await fastify.prisma.block
    .create({
      data: { blockerId: userId, blockedId: message.targetId },
    })
    .catch(() => {});

  const endedSessionId = await matchingService.blockUser(userId, message.targetId);
  if (endedSessionId) {
    ws.activeSessionId = undefined;
    await pubsub.publish(PUBSUB_CHANNELS.PARTNER_DISCONNECTED, {
      sessionId: endedSessionId,
      recipientId: message.targetId,
    });
  }

  send(ws, { type: 'USER_BLOCKED', userId: message.targetId });
}

async function handleDisconnect(
  ws: AuthenticatedWebSocket,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  savedPreferences: Map<string, SavedQueuePref>,
  pubsub: PubSubService
) {
  const userId = ws.userId;
  if (!userId) return;

  savedPreferences.delete(userId);
  await matchingService.leaveQueue(userId);

  const sessionId =
    ws.activeSessionId || (await fastify.redis.get(`user:active:${userId}`));
  if (sessionId && sessionId !== 'none' && sessionId !== 'queued') {
    await endSessionAndNotify(sessionId, userId, 'disconnect', fastify, matchingService, pubsub);
  }

  await fastify.prisma.user
    .update({
      where: { id: userId },
      data: { status: UserStatus.OFFLINE, lastActiveAt: new Date() },
    })
    .catch(() => {});
}

function send(ws: AuthenticatedWebSocket, message: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}
