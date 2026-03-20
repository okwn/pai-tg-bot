import { Bot, Context } from 'grammy';
import { loadConfig } from '@pai/config';
import { logger } from './utils/logger.js';
import { commandHandler } from './handlers/command.handler.js';
import { messageHandler } from './handlers/message.handler.js';
import { createMiddlewareChain } from './middleware/index.js';
import { getCommandRegistry } from './commands/registry.js';

let bot: Bot<Context> | null = null;

/**
 * Create and configure the Telegram bot
 */
export function createBot(): Bot<Context> {
  if (bot) return bot;

  const config = loadConfig();

  bot = new Bot<Context>(config.telegram.botToken, {
    // Webhook mode is used - bot receives updates via webhook
  });

  // Apply middleware chain
  const middlewareChain = createMiddlewareChain();
  for (const middleware of middlewareChain) {
    bot.use(middleware);
  }

  // Logging middleware - log all incoming updates
  bot.use(async (ctx, next) => {
    const updateType = getUpdateType(ctx);
    logger.updateReceived(ctx.update?.update_id || 0, updateType);
    await next();
  });

  // Register command handler (handles all /commands)
  bot.on('message:text', async (ctx, next) => {
    // Commands are handled by commandHandler first
    await commandHandler(ctx, next);
  });

  // Message handler for non-command messages
  bot.on('message:text', async (ctx, next) => {
    // Non-command messages flow through to messageHandler
    await messageHandler(ctx, next);
  });

  // Handle callbacks from inline keyboards
  bot.on('callback_query', async ctx => {
    logger.info('Callback query received', {
      chatId: ctx.chat?.id,
      userId: ctx.from?.id,
      data: ctx.callbackQuery?.data,
    });
    await ctx.answerCallbackQuery();
  });

  // Error handler
  bot.catch(err => {
    logger.error('Bot error', {
      error: err instanceof Error ? err.message : 'Unknown error',
      stack: err instanceof Error ? err.stack : undefined,
    });
  });

  console.log('[Telegram] Bot created');
  return bot;
}

/**
 * Get update type string for logging
 */
function getUpdateType(ctx: Context): string {
  if (ctx.message) {
    if ('text' in ctx.message) return 'message:text';
    if ('photo' in ctx.message) return 'message:photo';
    if ('video' in ctx.message) return 'message:video';
    if ('document' in ctx.message) return 'message:document';
    return 'message:unknown';
  }
  if (ctx.editedMessage) return 'edited_message';
  if (ctx.callbackQuery) return 'callback_query';
  if (ctx.inlineQuery) return 'inline_query';
  if (ctx.chosenInlineResult) return 'chosen_inline_result';
  return 'unknown';
}

/**
 * Get the bot instance
 */
export function getBot(): Bot<Context> {
  if (!bot) {
    throw new Error('Bot not created. Call createBot() first.');
  }
  return bot;
}

/**
 * Close the bot gracefully
 */
export async function closeBot(): Promise<void> {
  if (bot) {
    await bot.stop();
    bot = null;
    console.log('[Telegram] Bot stopped');
  }
}

/**
 * Set bot commands for Telegram's command menu
 */
export async function setBotCommands(): Promise<void> {
  const botInstance = getBot();
  const registry = getCommandRegistry();
  const commands = registry.getTelegramCommands();

  try {
    await botInstance.api.setMyCommands(commands);
    logger.info('Bot commands set', { count: commands.length });
  } catch (error) {
    logger.error('Failed to set bot commands', {
      error: error instanceof Error ? error.message : 'Unknown',
    });
  }
}
