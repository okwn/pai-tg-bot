import { getBot, setBotCommands } from './bot.js';
import { loadConfig } from '@pai/config';
import { logger } from './utils/logger.js';

let webhookInfo: { url: string } | null = null;

/**
 * Set up the webhook for receiving Telegram updates
 */
export async function setupWebhook(): Promise<void> {
  const config = loadConfig();
  const bot = getBot();

  const webhookUrl = `${config.fastify.host}:${config.fastify.port}${config.telegram.webhookPath}`;

  try {
    // Set the webhook
    await bot.api.setWebhook(webhookUrl, {
      secret_token: config.telegram.webhookSecret,
    });

    webhookInfo = { url: webhookUrl };
    logger.webhookSet(webhookUrl);

    // Set bot commands for command menu
    await setBotCommands();
  } catch (error) {
    logger.webhookError(error instanceof Error ? error.message : 'Unknown');
    throw error;
  }
}

/**
 * Get current webhook info
 */
export async function getWebhookInfo(): Promise<{ url: string } | null> {
  if (webhookInfo) return webhookInfo;

  try {
    const bot = getBot();
    const info = await bot.api.getWebhookInfo();
    if (info.url) {
      webhookInfo = { url: info.url };
      return webhookInfo;
    }
  } catch (error) {
    logger.error('Failed to get webhook info', {
      error: error instanceof Error ? error.message : 'Unknown',
    });
  }

  return null;
}

/**
 * Delete the webhook (useful for switching to long polling)
 */
export async function deleteWebhook(): Promise<void> {
  try {
    const bot = getBot();
    await bot.api.deleteWebhook();
    webhookInfo = null;
    console.log('[Telegram] Webhook deleted');
  } catch (error) {
    logger.error('Failed to delete webhook', {
      error: error instanceof Error ? error.message : 'Unknown',
    });
    throw error;
  }
}

/**
 * Set webhook with explicit URL
 */
export async function setWebhook(url: string, secret?: string): Promise<void> {
  const bot = getBot();
  await bot.api.setWebhook(url, {
    secret_token: secret,
  });
  webhookInfo = { url };
  logger.webhookSet(url);
}
