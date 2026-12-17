// Random Vibz Backend - Geolocation Route
import { FastifyInstance } from 'fastify';
import { getOrCreateMembershipConfig } from '../services/payment.service.js';
import { resolveGeoFromRequest } from '../services/geo.service.js';

export async function registerGeoRoutes(app: FastifyInstance) {
  app.get('/api/geo', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    let billingDays = 30;
    try {
      const plan = await getOrCreateMembershipConfig(app.prisma);
      billingDays = plan.billingIntervalDays;
    } catch {
      // Fallback cleanly to default 30-day cycle if DB is temporarily unavailable
    }

    const geo = await resolveGeoFromRequest(request, billingDays);
    return { success: true, data: geo };
  });
}
