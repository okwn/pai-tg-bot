import { FastifyRequest, FastifyReply } from 'fastify';
import { getBot } from '@pai/telegram';
import { loadConfig } from '@pai/config';

/**
 * Webhook handler for Telegram updates
 * Non-blocking: immediately responds to Telegram
 */
export async function webhookHandler(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const config = loadConfig();

  // Verify Telegram secret token
  const secretToken = request.headers['x-telegram-bot-api-secret-token'];
  if (secretToken !== config.telegram.webhookSecret) {
    console.warn('[Webhook] Invalid secret token from:', request.ip);
    reply.code(403).send({ error: 'Forbidden' });
    return;
  }

  try {
    const bot = getBot();

    // Process update asynchronously - don't await
    bot.handleUpdate(request.body as any).catch(err => {
      console.error('[Webhook] Error handling update:', err);
    });

    // Respond immediately (Telegram requires quick response)
    reply.code(200).send({ ok: true });
  } catch (error) {
    console.error('[Webhook] Failed to process update:', error);
    reply.code(500).send({ error: 'Internal server error' });
  }
}
