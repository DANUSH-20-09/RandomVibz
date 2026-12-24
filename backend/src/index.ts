// Random Vibz Backend - Main Entry Point
import Fastify from 'fastify';
import { config, isTurnConfigured } from './config.js';
import { registerPlugins } from './plugins/index.js';
import { registerRoutes } from './routes/index.js';
import { setupWebSocket } from './websocket/index.js';
import { logger } from './utils/logger.js';

const app = Fastify({
  logger: config.NODE_ENV !== 'test',
  trustProxy: true,
});

async function start() {
  try {
    // Register plugins (cors, cookie, rate-limit, websocket, etc.)
    await registerPlugins(app);

    // Register REST API routes
    await registerRoutes(app);

    // Setup WebSocket handling
    setupWebSocket(app);

    // Health check endpoint
    app.get('/health', async () => ({
      status: 'ok',
      onlineCount: app.getOnlineCount ? app.getOnlineCount() : 0,
      turnstileConfigured: Boolean(config.CLOUDFLARE_TURNSTILE_SECRET_KEY?.trim()),
      turnConfigured: isTurnConfigured(),
      timestamp: new Date().toISOString(),
    }));

    // Start server
    const port = config.PORT;
    const host = config.HOST;

    await app.listen({ port, host });
    logger.info(`🚀 Server running at http://${host}:${port}`);
    logger.info(`📝 Environment: ${config.NODE_ENV}`);

    if (!config.CLOUDFLARE_TURNSTILE_SECRET_KEY?.trim()) {
      logger.warn(
        'CLOUDFLARE_TURNSTILE_SECRET_KEY is not configured. Set CLOUDFLARE_TURNSTILE_SECRET_KEY on Render to verify Turnstile tokens in production.'
      );
    }
    if (!isTurnConfigured()) {
      logger.warn(
        'No TURN server configured. Set BATON_PROJECT + BATON_TURN_SECRET or TURN_URLS + TURN_USERNAME + TURN_CREDENTIAL on Render for reliable 5G/CGNAT WebRTC video calls.'
      );
    }
  } catch (err) {
    logger.error(err, 'Failed to start server');
    process.exit(1);
  }
}

// Graceful shutdown
const signals = ['SIGTERM', 'SIGINT'];
for (const signal of signals) {
  process.on(signal, async () => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    await app.close();
    process.exit(0);
  });
}

start();

export { app };