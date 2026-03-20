import { Context, NextFunction } from 'grammy';
import { rateLimitService } from '../services/rateLimit.service.js';
import { chatSettingsService } from '../services/chatSettings.service.js';
import { logger } from '../utils/logger.js';
import { isPrivateChat, extractCommand } from '../utils/shouldRespond.js';

export interface RateLimiterConfig {
  limit: number; // max messages per window
  window: number; // window in seconds
  enabled?: boolean;
}

/**
 * Rate limiting middleware
 * Limits message rate per user per chat
 */
export function rateLimiter(config?: Partial<RateLimiterConfig>) {
  const defaultConfig: RateLimiterConfig = {
    limit: config?.limit || 10,
    window: config?.window || 60,
    enabled: config?.enabled !== false,
  };

  return async (ctx: Context, next: NextFunction): Promise<void> => {
    if (!defaultConfig.enabled) {
      return next();
    }

    // Skip rate limiting for DMs (use separate config if needed)
    if (isPrivateChat(ctx)) {
      return next();
    }

    const chatId = ctx.chat.id;
    const userId = ctx.from?.id;

    if (!userId) {
      return next();
    }

    // Get chat-specific rate limit
    const settings = await chatSettingsService.getSettings(chatId.toString());
    const limit = settings.rateLimit || defaultConfig.limit;
    const window = 60; // 1 minute window

    const isLimited = await rateLimitService.isRateLimited(chatId, userId, limit, window);

    if (isLimited) {
      logger.rateLimited(chatId, userId, extractCommand(ctx.message?.text) || 'unknown');
      // Don't respond to rate limited requests, just skip
      return;
    }

    return next();
  };
}

/**
 * Cooldown middleware for commands
 * Prevents command spam
 */
export function commandCooldown(seconds: number) {
  return async (ctx: Context, next: NextFunction): Promise<void> => {
    const chatId = ctx.chat.id;
    const userId = ctx.from?.id;
    const command = extractCommand(ctx.message?.text) || 'unknown';

    if (!userId) {
      return next();
    }

    const isOnCooldown = await rateLimitService.isOnCooldown(chatId, userId, command);

    if (isOnCooldown) {
      const remaining = await rateLimitService.getCooldownRemaining(chatId, userId, command);
      if (ctx.chat.type !== 'private') {
        await ctx.reply(`Please wait ${remaining}s before using this command again.`);
      }
      return;
    }

    // Set cooldown
    await rateLimitService.setCooldown(chatId, userId, command, seconds);

    return next();
  };
}
