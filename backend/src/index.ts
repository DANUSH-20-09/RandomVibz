// Random Vibz Backend - Main Entry Point
import Fastify from 'fastify';
import { config } from './config.js';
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
      timestamp: new Date().toISOString(),
    }));

    // Start server
    const port = config.PORT;
    const host = config.HOST;

    await app.listen({ port, host });
    logger.info(`🚀 Server running at http://${host}:${port}`);
    logger.info(`📝 Environment: ${config.NODE_ENV}`);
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