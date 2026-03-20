import { Context, NextFunction } from 'grammy';
import { rateLimitService } from '../services/rateLimit.service.js';
import { chatSettingsService } from '../services/chatSettings.service.js';
import { logger } from '../utils/logger.js';
import { isPrivateChat } from '../utils/shouldRespond.js';

export interface AntiSpamConfig {
  threshold?: number; // messages that trigger spam flag
  window?: number; // time window in seconds
  enabled?: boolean;
}

/**
 * Anti-spam middleware
 * Detects and suppresses spam behavior
 */
export function antiSpam(config?: AntiSpamConfig) {
  const defaultConfig: Required<AntiSpamConfig> = {
    threshold: config?.threshold || 5,
    window: config?.window || 10,
    enabled: config?.enabled !== false,
  };

  return async (ctx: Context, next: NextFunction): Promise<void> => {
    if (!defaultConfig.enabled) {
      return next();
    }

    // Skip for DMs
    if (isPrivateChat(ctx)) {
      return next();
    }

    const chatId = ctx.chat.id;
    const userId = ctx.from?.id;

    if (!userId) {
      return next();
    }

    // Check chat-specific setting
    const settings = await chatSettingsService.getSettings(chatId.toString());
    if (!settings.antiSpamEnabled) {
      return next();
    }

    const threshold = settings.rateLimit || defaultConfig.threshold;
    const window = defaultConfig.window;

    const isSpam = await rateLimitService.isSpam(chatId, userId, threshold, window);

    if (isSpam) {
      logger.warn(`Spam detected from user ${userId} in chat ${chatId}`);
      // Don't respond, just skip processing
      // In production, you might want to warn or mute the user
      return;
    }

    return next();
  };
}
