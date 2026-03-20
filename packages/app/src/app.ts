import Fastify, { FastifyInstance } from 'fastify';
import { loadConfig } from '@pai/config';
import { webhookHandler } from '../telegram/src/webhook-route.js';
import { healthRoutes } from './routes/health.js';
import { statusRoutes } from './routes/status.js';

let app: FastifyInstance | null = null;

/**
 * Create and configure Fastify app
 */
export function createApp(): FastifyInstance {
  if (app) return app;

  const config = loadConfig();

  app = Fastify({
    logger: {
      level: config.app.logLevel,
      transport:
        config.app.nodeEnv === 'development'
          ? {
              target: 'pino-pretty',
              options: { colorize: true },
            }
          : undefined,
    },
    // Disable body parsing for webhook route (we need raw body for Telegram signature verification)
    bodyLimit: 1048576, // 1MB
  });

  // Register health routes
  app.register(healthRoutes, { prefix: '/health' });

  // Register bot status routes
  app.register(statusRoutes, { prefix: '/status' });

  // Register webhook route
  app.post(config.telegram.webhookPath, {
    config: {
      rawBody: true,
    },
  }, webhookHandler);

  // Root route
  app.get('/', async () => ({
    name: 'Pai',
    version: '0.1.0',
    status: 'running',
  }));

  console.log('[Fastify] App created');
  return app;
}

/**
 * Get the Fastify app instance
 */
export function getApp(): FastifyInstance {
  if (!app) {
    throw new Error('App not created. Call createApp() first.');
  }
  return app;
}
