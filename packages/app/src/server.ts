import { createApp, getApp } from './app.js';
import { loadConfig } from '@pai/config';
import { closePool } from '@pai/db';
import { closeQueues, closeWorkers } from '@pai/jobs';
import { closeBot } from '@pai/telegram';

let server: ReturnType<typeof getApp>['server'] | null = null;

/**
 * Start the Fastify server
 */
export async function startServer(): Promise<void> {
  const config = loadConfig();
  const app = createApp();

  try {
    await app.listen({
      host: config.fastify.host,
      port: config.fastify.port,
    });

    server = app.server;

    console.log(`[Server] Running at http://${config.fastify.host}:${config.fastify.port}`);
    console.log(`[Server] Webhook endpoint: ${config.telegram.webhookPath}`);
  } catch (error) {
    app.log.error(error);
    throw error;
  }
}

/**
 * Stop the server and clean up resources
 */
export async function stopServer(): Promise<void> {
  console.log('[Server] Shutting down...');

  // Close Fastify
  if (server) {
    await server.close();
    server = null;
  }

  // Close bot
  await closeBot();

  // Close workers
  await closeWorkers();

  // Close queues
  await closeQueues();

  // Close database pool
  await closePool();

  console.log('[Server] Shutdown complete');
}

/**
 * Get the underlying HTTP server
 */
export function getServer(): typeof server {
  return server;
}
