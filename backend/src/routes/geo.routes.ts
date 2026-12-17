// Random Vibz Backend - Geolocation Route
import { FastifyInstance } from 'fastify';
import { resolveGeoFromRequest } from '../services/geo.service.js';

export async function registerGeoRoutes(app: FastifyInstance) {
  app.get('/api/geo', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const geo = await resolveGeoFromRequest(request);
    return { success: true, data: geo };
  });
}
