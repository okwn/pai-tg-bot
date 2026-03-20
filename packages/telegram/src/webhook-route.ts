import { FastifyRequest, FastifyReply } from 'fastify';
import { getBot } from './bot.js';
import { loadConfig } from '@pai/config';
import { logger } from './utils/logger.js';

/**
 * Webhook request handler for Fastify
 * Non-blocking: delegates to grammY bot for processing
 */
export async function webhookHandler(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const config = loadConfig();

  // Verify secret token
  const secretToken = request.headers['x-telegram-bot-api-secret-token'];
  if (secretToken !== config.telegram.webhookSecret) {
    logger.warn('Invalid webhook secret from:', request.ip);
    reply.code(403).send({ error: 'Forbidden' });
    return;
  }

  try {
    const bot = getBot();

    // Process the update - this is async but we don't wait for completion
    // grammY handles the processing internally
    bot.handleUpdate(request.body as any).catch(err => {
      logger.error('Error handling update', {
        error: err instanceof Error ? err.message : 'Unknown',
      });
    });

    // Respond immediately to Telegram (non-blocking requirement)
    reply.code(200).send({ ok: true });
  } catch (error) {
    logger.error('Webhook handler error', {
      error: error instanceof Error ? error.message : 'Unknown',
    });
    reply.code(500).send({ error: 'Internal server error' });
  }
}
