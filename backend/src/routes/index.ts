// Random Vibz Backend - Route Registration
import { FastifyInstance } from 'fastify';
import { requireAdult } from '../middleware/auth.js';
import { TurnCredentialService } from '../services/turn.js';
import { registerAuthRoutes } from './auth.routes.js';
import { registerUserRoutes } from './user.routes.js';
import { registerSafetyRoutes } from './safety.routes.js';
import { registerMembershipRoutes } from './membership.routes.js';
import { registerAdminRoutes } from './admin.routes.js';
import { registerGeoRoutes } from './geo.routes.js';

export async function registerRoutes(app: FastifyInstance) {
  // Public Health Check
  app.get('/api/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
  }));

  // Honest real-time online count (never fabricated)
  app.get('/api/metrics/online', async () => ({
    success: true,
    data: {
      onlineUsers: app.getOnlineCount ? app.getOnlineCount() : 0,
    },
  }));

  // Domain Route Modules
  await registerAuthRoutes(app);
  await registerUserRoutes(app);
  await registerSafetyRoutes(app);
  await registerMembershipRoutes(app);
  await registerAdminRoutes(app);
  await registerGeoRoutes(app);

  // Active Chat Sessions Snapshot
  app.get('/api/sessions/active', { preHandler: requireAdult }, async (request) => {
    const userId = request.user!.sub;

    const [textSession, videoSession] = await Promise.all([
      app.prisma.textSession.findFirst({
        where: { OR: [{ user1Id: userId }, { user2Id: userId }], status: 'ACTIVE' },
        include: {
          user1: { select: { id: true, username: true, displayName: true, avatarUrl: true, country: true, language: true } },
          user2: { select: { id: true, username: true, displayName: true, avatarUrl: true, country: true, language: true } },
          messages: { take: 50, orderBy: { createdAt: 'desc' } },
        },
      }),
      app.prisma.videoSession.findFirst({
        where: {
          OR: [{ user1Id: userId }, { user2Id: userId }],
          status: { in: ['CONNECTING', 'ACTIVE'] },
        },
        include: {
          user1: { select: { id: true, username: true, displayName: true, avatarUrl: true, country: true, language: true } },
          user2: { select: { id: true, username: true, displayName: true, avatarUrl: true, country: true, language: true } },
        },
      }),
    ]);

    return { success: true, data: { textSession, videoSession } };
  });

  // WebRTC TURN / STUN Credentials
  app.get('/api/webrtc/turn', { preHandler: requireAdult }, async (request) => {
    const credentials = TurnCredentialService.generateCredentials(request.user!.sub);
    return { success: true, data: credentials };
  });
}
