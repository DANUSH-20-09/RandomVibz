// Random Vibz Backend - WebSocket Handler
import { FastifyInstance, FastifyRequest } from 'fastify';
import { WebSocket } from 'ws';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { MatchingService } from '../services/matching.js';
import { PubSubService, PUBSUB_CHANNELS } from '../services/pubsub.js';
import { ClientMessage, ServerMessage, JwtPayload, UserStatus } from '@randomvibz/shared';
import { logger } from '../utils/logger.js';
import { PrismaClient, SessionStatus, SignalType } from '@prisma/client';

interface AuthenticatedWebSocket extends WebSocket {
  userId?: string;
  user?: JwtPayload;
  sessionId?: string;
  isVideo?: boolean;
}

interface PendingMatch {
  userId: string;
  preferences: { country?: string; language?: string };
  isVideo: boolean;
  ws: AuthenticatedWebSocket;
  resolve: (value: void | PromiseLike<void>) => void;
  reject: (reason?: Error) => void;
}

interface WebSocketRequest extends FastifyRequest {
  query: {
    token?: string;
  };
}

function setupPubSubListeners(pubsub: PubSubService, activeConnections: Map<string, WebSocket>) {
  // Text message forwarding
  pubsub.subscribe(PUBSUB_CHANNELS.TEXT_MESSAGE, (payload) => {
    const { sessionId, message, excludeUserId } = payload as { sessionId: string; message: ServerMessage; excludeUserId?: string };
    // In a real implementation, we'd track which user is in which session
    // For now, broadcast to all connections except sender
  });

  // Video signal forwarding
  pubsub.subscribe(PUBSUB_CHANNELS.VIDEO_SIGNAL, (payload) => {
    const { sessionId, signal, fromUserId } = payload as { sessionId: string; signal: unknown; fromUserId: string };
  });

  // Session end notification
  pubsub.subscribe(PUBSUB_CHANNELS.SESSION_END, (payload) => {
    const { sessionId, userId } = payload as { sessionId: string; userId: string };
  });

  // Partner disconnected
  pubsub.subscribe(PUBSUB_CHANNELS.PARTNER_DISCONNECTED, (payload) => {
    const { sessionId, userId } = payload as { sessionId: string; userId: string };
  });

  // Match found
  pubsub.subscribe(PUBSUB_CHANNELS.MATCH_FOUND, (payload) => {
    const { sessionId, userId, partner, isVideo } = payload as { sessionId: string; userId: string; partner: unknown; isVideo: boolean };
  });
}

export function setupWebSocket(app: FastifyInstance) {
  const matchingService = new MatchingService(app.redis, app.prisma);
  const pubsub = app.pubsub;
  const pendingMatches = new Map<string, PendingMatch>(); // userId -> pending match

  // Track active WebSocket connections for message forwarding
  const activeConnections = new Map<string, WebSocket>(); // userId -> ws

  // Subscribe to PubSub channels for message forwarding
  // setupPubSubListeners(pubsub, activeConnections);

  // WebSocket route with authentication
  app.register(async function (fastify) {
    fastify.get('/ws', { websocket: true }, async (connection: AuthenticatedWebSocket, request: FastifyRequest) => {
      // Track this connection
      connection.on('open', () => {
        if (connection.userId) {
          activeConnections.set(connection.userId, connection);
        }
      });

      connection.on('close', () => {
        if (connection.userId) {
          activeConnections.delete(connection.userId);
        }
      });

      // Authenticate via query param token or cookie
      const token = (request.query as { token?: string })?.token ||
        request.cookies?.accessToken ||
        request.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        connection.close(4001, 'Authentication required');
        return;
      }

      try {
        const decoded = jwt.verify(token, config.JWT_SECRET) as JwtPayload;
        const user = await fastify.prisma.user.findUnique({
          where: { id: decoded.sub },
          select: { id: true, isActive: true, isSuspended: true, role: true, status: true },
        });

        if (!user || !user.isActive || user.isSuspended) {
          connection.close(4002, 'Account disabled or suspended');
          return;
        }

        connection.userId = user.id;
        connection.user = { ...decoded, role: user.role };

        // Update user status to ONLINE
        await fastify.prisma.user.update({
          where: { id: user.id },
          data: { status: UserStatus.ONLINE, lastActiveAt: new Date() },
        });

        logger.info({ userId: user.id }, 'WebSocket connected');

        // Send connection acknowledged
        send(connection, { type: 'HEARTBEAT_ACK' });

        // Handle messages
        connection.on('message', async (data: Buffer) => {
          try {
            const message = JSON.parse(data.toString()) as ClientMessage;
            await handleMessage(connection, message, fastify, matchingService, pendingMatches, pubsub);
          } catch (err) {
            logger.warn({ err, userId: connection.userId }, 'Invalid WebSocket message');
            send(connection, {
              type: 'ERROR',
              code: 'INVALID_MESSAGE',
              message: 'Invalid message format',
            });
          }
        });

        // Handle close
        connection.on('close', async (code: number, reason: Buffer) => {
          logger.info({ userId: connection.userId, code, reason: reason.toString() }, 'WebSocket closed');
          await handleDisconnect(connection, fastify, matchingService, pendingMatches, pubsub);
        });

        // Handle errors
        connection.on('error', (err: Error) => {
          logger.error({ err, userId: connection.userId }, 'WebSocket error');
        });

        // Heartbeat interval
        const heartbeatInterval = setInterval(() => {
          if (connection.readyState === WebSocket.OPEN) {
            send(connection, { type: 'HEARTBEAT_ACK' });
          } else {
            clearInterval(heartbeatInterval);
          }
        }, 30000);

        connection.on('close', () => clearInterval(heartbeatInterval));
      } catch (err) {
        if (err instanceof jwt.TokenExpiredError) {
          connection.close(4003, 'Token expired');
        } else if (err instanceof jwt.JsonWebTokenError) {
          connection.close(4004, 'Invalid token');
        } else {
          connection.close(4000, 'Authentication failed');
        }
      }
    });
  });

  logger.info('✅ WebSocket handler registered');
}

async function handleMessage(
  ws: AuthenticatedWebSocket,
  message: ClientMessage,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  pendingMatches: Map<string, PendingMatch>,
  pubsub: PubSubService
) {
  const userId = ws.userId!;

  switch (message.type) {
    case 'JOIN_TEXT_QUEUE':
      await handleJoinQueue(ws, message.preferences, false, fastify, matchingService, pendingMatches);
      break;

    case 'JOIN_VIDEO_QUEUE':
      await handleJoinQueue(ws, message.preferences, true, fastify, matchingService, pendingMatches);
      break;

    case 'LEAVE_QUEUE':
      await handleLeaveQueue(ws, fastify, matchingService, pendingMatches);
      break;

    case 'TEXT_MESSAGE':
      await handleTextMessage(ws, message, fastify, pubsub);
      break;

    case 'NEXT_USER':
      await handleNextUser(ws, message.sessionId, fastify, matchingService, pendingMatches, pubsub);
      break;

    case 'END_SESSION':
      await handleEndSession(ws, message.sessionId, fastify, matchingService, pubsub);
      break;

    case 'VIDEO_SIGNAL':
      await handleVideoSignal(ws, message as { type: 'VIDEO_SIGNAL'; sessionId: string; signal: { type: 'offer' | 'answer' | 'ice-candidate' | 'end'; payload: unknown } }, fastify, pubsub);
      break;

    case 'REPORT_USER':
      await handleReportUser(ws, message, fastify);
      break;

    case 'BLOCK_USER':
      await handleBlockUser(ws, message, fastify, matchingService);
      break;

    case 'HEARTBEAT':
      send(ws, { type: 'HEARTBEAT_ACK' });
      break;

    default:
      send(ws, { type: 'ERROR', code: 'UNKNOWN_MESSAGE_TYPE', message: 'Unknown message type' });
  }
}

async function handleJoinQueue(
  ws: AuthenticatedWebSocket,
  preferences: { country?: string; language?: string } | undefined,
  isVideo: boolean,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  pendingMatches: Map<string, PendingMatch>
) {
  const userId = ws.userId!;

  try {
    // Check if already in a session
    const activeKey = `user:active:${userId}`;
    const existingSession = await fastify.redis.get(activeKey);
    if (existingSession && existingSession !== 'none' && existingSession !== 'queued') {
      send(ws, { type: 'ERROR', code: 'ALREADY_IN_SESSION', message: 'You are already in a session' });
      return;
    }

    // Join queue
    await matchingService.joinQueue(userId, preferences || {}, isVideo);

    // Store pending match for immediate matching attempt
    const pending: PendingMatch = {
      userId,
      preferences: preferences || {},
      isVideo,
      ws,
      resolve: () => {},
      reject: () => {},
    };
    pendingMatches.set(userId, pending);

    send(ws, { type: 'QUEUE_JOINED', queueType: isVideo ? 'video' : 'text' });

    // Try to find match immediately
    await tryMatch(userId, fastify, matchingService, pendingMatches);
  } catch (err) {
    if (err instanceof Error && err.message === 'USER_ALREADY_IN_SESSION') {
      send(ws, { type: 'ERROR', code: 'ALREADY_IN_SESSION', message: 'You are already in a session' });
    } else {
      logger.error({ err, userId }, 'Failed to join queue');
      send(ws, { type: 'ERROR', code: 'QUEUE_ERROR', message: 'Failed to join queue' });
    }
  }
}

async function handleLeaveQueue(
  ws: AuthenticatedWebSocket,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  pendingMatches: Map<string, PendingMatch>
) {
  const userId = ws.userId!;
  await matchingService.leaveQueue(userId);
  pendingMatches.delete(userId);
  send(ws, { type: 'SESSION_ENDED', sessionId: '' });
}

async function tryMatch(
  userId: string,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  pendingMatches: Map<string, PendingMatch>
) {
  const pending = pendingMatches.get(userId);
  if (!pending) return;

  const match = await matchingService.findMatch(userId, pending.preferences, pending.isVideo);

  if (match) {
    // Notify both users
    send(pending.ws, {
      type: 'MATCH_FOUND',
      sessionId: match.sessionId,
      partner: match.partnerProfile,
      isVideo: pending.isVideo,
    });

    // Publish match found event for partner notification
    // The partner's WebSocket will receive this via PubSub
    await matchingService.pubsub.publish('match:found', {
      sessionId: match.sessionId,
      userId: match.partnerId,
      partner: match.partnerProfile,
      isVideo: pending.isVideo,
    });

    pendingMatches.delete(userId);
    // Also remove partner from pending if they were waiting
    pendingMatches.delete(match.partnerId);
  }
}

async function handleTextMessage(
  ws: AuthenticatedWebSocket,
  message: { type: 'TEXT_MESSAGE'; sessionId: string; content: string },
  fastify: FastifyInstance,
  pubsub: PubSubService
) {
  const userId = ws.userId!;

  // Verify session belongs to user
  const session = await fastify.prisma.textSession.findUnique({
    where: { id: message.sessionId },
    select: { user1Id: true, user2Id: true, status: true },
  });

  if (!session || session.status !== 'ACTIVE') {
    send(ws, { type: 'ERROR', code: 'SESSION_NOT_FOUND', message: 'Session not found or ended' });
    return;
  }

  if (session.user1Id !== userId && session.user2Id !== userId) {
    send(ws, { type: 'ERROR', code: 'FORBIDDEN', message: 'Not a participant in this session' });
    return;
  }

  // Save message
  const savedMessage = await fastify.prisma.textMessage.create({
    data: {
      sessionId: message.sessionId,
      senderId: userId,
      content: message.content,
    },
    select: { id: true, senderId: true, content: true, createdAt: true },
  });

  // Broadcast to both participants via PubSub
  const partnerId = session.user1Id === userId ? session.user2Id : session.user1Id;

  // Send to sender
  send(ws, {
    type: 'TEXT_MESSAGE',
    sessionId: message.sessionId,
    message: {
      id: savedMessage.id,
      senderId: savedMessage.senderId,
      content: savedMessage.content,
      createdAt: savedMessage.createdAt.toISOString(),
    },
  });

  // Send to partner via PubSub
  await pubsub.publish('text:message', {
    sessionId: message.sessionId,
    message: {
      id: savedMessage.id,
      senderId: savedMessage.senderId,
      content: savedMessage.content,
      createdAt: savedMessage.createdAt.toISOString(),
    },
    recipientId: partnerId,
  });
}

async function handleNextUser(
  ws: AuthenticatedWebSocket,
  sessionId: string,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  pendingMatches: Map<string, PendingMatch>,
  pubsub: PubSubService
) {
  const userId = ws.userId!;

  // End current session
  await endSessionInternal(sessionId, userId, fastify, matchingService, pubsub);

  // Re-join queue with same preferences
  const pending = pendingMatches.get(userId);
  if (pending) {
    await matchingService.joinQueue(userId, pending.preferences, pending.isVideo);
    await tryMatch(userId, fastify, matchingService, pendingMatches);
  }
}

async function handleEndSession(
  ws: AuthenticatedWebSocket,
  sessionId: string,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  pubsub: PubSubService
) {
  const userId = ws.userId!;
  await endSessionInternal(sessionId, userId, fastify, matchingService, pubsub);
  send(ws, { type: 'SESSION_ENDED', sessionId });
}

async function endSessionInternal(
  sessionId: string,
  userId: string,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  pubsub: PubSubService
) {
  // Determine if video or text session
  const videoSession = await fastify.prisma.videoSession.findUnique({
    where: { id: sessionId },
    select: { user1Id: true, user2Id: true, status: true },
  });

  const textSession = !videoSession ? await fastify.prisma.textSession.findUnique({
    where: { id: sessionId },
    select: { user1Id: true, user2Id: true, status: true },
  }) : null;

  const session = videoSession || textSession;
  if (!session) return;

  const isVideo = !!videoSession;
  await matchingService.endSession(sessionId, isVideo, userId);

  // Notify partner via PubSub
  const partnerId = session.user1Id === userId ? session.user2Id : session.user1Id;
  await pubsub.publish('session:end', { sessionId, userId });
}

async function handleVideoSignal(
  ws: AuthenticatedWebSocket,
  message: { type: 'VIDEO_SIGNAL'; sessionId: string; signal: { type: 'offer' | 'answer' | 'ice-candidate' | 'end'; payload: unknown } },
  fastify: FastifyInstance,
  pubsub: PubSubService
) {
  const userId = ws.userId!;

  // Verify session
  const session = await fastify.prisma.videoSession.findUnique({
    where: { id: message.sessionId },
    select: { user1Id: true, user2Id: true, status: true },
  });

  if (!session || (session.user1Id !== userId && session.user2Id !== userId)) {
    send(ws, { type: 'ERROR', code: 'SESSION_NOT_FOUND', message: 'Session not found' });
    return;
  }

  // Save signal for debugging/reconnection
  await fastify.prisma.videoSignal.create({
    data: {
      sessionId: message.sessionId,
      fromUserId: userId,
      type: message.signal.type as SignalType,
      payload: message.signal.payload as any,
    },
  });

  // Forward to partner via PubSub
  const partnerId = session.user1Id === userId ? session.user2Id : session.user1Id;
  await pubsub.publish('video:signal', {
    sessionId: message.sessionId,
    signal: message.signal,
    fromUserId: userId,
  });

  // Update session status if connecting
  if (message.signal.type === 'answer' && session.status === 'CONNECTING') {
    await fastify.prisma.videoSession.update({
      where: { id: message.sessionId },
      data: { status: SessionStatus.ACTIVE, connectedAt: new Date() },
    });
  }
}

async function handleReportUser(
  ws: AuthenticatedWebSocket,
  message: { type: 'REPORT_USER'; targetId: string; reason: string; description?: string },
  fastify: FastifyInstance
) {
  const userId = ws.userId!;

  // Prevent self-report
  if (message.targetId === userId) {
    send(ws, { type: 'ERROR', code: 'SELF_REPORT', message: 'Cannot report yourself' });
    return;
  }

  // Create report
  const report = await fastify.prisma.report.create({
    data: {
      reporterId: userId,
      reportedId: message.targetId,
      reason: message.reason as any,
      description: message.description,
    },
  });

  send(ws, { type: 'USER_REPORTED', reportId: report.id });
}

async function handleBlockUser(
  ws: AuthenticatedWebSocket,
  message: { type: 'BLOCK_USER'; targetId: string },
  fastify: FastifyInstance,
  matchingService: MatchingService
) {
  const userId = ws.userId!;

  if (message.targetId === userId) {
    send(ws, { type: 'ERROR', code: 'SELF_BLOCK', message: 'Cannot block yourself' });
    return;
  }

  // Create block in database
  await fastify.prisma.block.create({
    data: {
      blockerId: userId,
      blockedId: message.targetId,
    },
  }).catch(() => {}); // Ignore duplicate

  // Add to Redis blocked set
  await matchingService.blockUser(userId, message.targetId);

  send(ws, { type: 'USER_BLOCKED', userId: message.targetId });
}

async function handleDisconnect(
  ws: AuthenticatedWebSocket,
  fastify: FastifyInstance,
  matchingService: MatchingService,
  pendingMatches: Map<string, PendingMatch>,
  pubsub: PubSubService
) {
  const userId = ws.userId;
  if (!userId) return;

  // Remove from pending matches
  pendingMatches.delete(userId);

  // Leave queue
  await matchingService.leaveQueue(userId);

  // Check if in active session
  const activeKey = `user:active:${userId}`;
  const sessionId = await fastify.redis.get(activeKey);

  if (sessionId && sessionId !== 'none' && sessionId !== 'queued') {
    // End session
    await endSessionInternal(sessionId, userId, fastify, matchingService, pubsub);
  }

  // Update user status to OFFLINE
  await fastify.prisma.user.update({
    where: { id: userId },
    data: { status: UserStatus.OFFLINE, lastActiveAt: new Date() },
  });
}

function send(ws: AuthenticatedWebSocket, message: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}