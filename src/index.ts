import { loadConfig } from '@pai/config';
import { createApp } from '@pai/app';
import { startServer, stopServer } from '@pai/app';
import { createBot, setupWebhook } from '@pai/telegram';
import { createQueues } from '@pai/jobs';
import { createWorkers } from '@pai/jobs';
import { registerProviders } from '@pai/providers';
import { getPool } from '@pai/db';

async function main(): Promise<void> {
  console.log('Starting Pai Telegram Bot...');

  // Load configuration
  const config = loadConfig();
  console.log(`[Main] Environment: ${config.app.nodeEnv}`);

  // Initialize database pool
  console.log('[Main] Connecting to database...');
  const pool = getPool();
  await pool.connect();
  console.log('[Main] Database connected');

  // Register LLM providers
  console.log('[Main] Registering providers...');
  registerProviders();

  // Create queues
  console.log('[Main] Creating job queues...');
  createQueues();

  // Create workers
  console.log('[Main] Creating workers...');
  createWorkers();

  // Create bot
  console.log('[Main] Creating Telegram bot...');
  createBot();

  // Set up webhook
  console.log('[Main] Setting up webhook...');
  await setupWebhook();

  // Create Fastify app
  console.log('[Main] Creating Fastify app...');
  createApp();

  // Start server
  console.log('[Main] Starting server...');
  await startServer();

  console.log(`[Main] ${config.bot.name} is running!`);

  // Graceful shutdown
  const shutdown = async (signal: string): Promise<void> => {
    console.log(`[Main] Received ${signal}, shutting down...`);
    await stopServer();
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch(error => {
  console.error('[Main] Fatal error:', error);
  process.exit(1);
});
