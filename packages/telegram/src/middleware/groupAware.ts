import { Context, NextFunction } from 'grammy';
import { chatSettingsService } from '../services/chatSettings.service.js';
import { logger } from '../utils/logger.js';

/**
 * Group-aware middleware
 * Loads chat settings and attaches to context
 */
export function groupAware() {
  return async (ctx: Context, next: NextFunction): Promise<void> => {
    if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
      try {
        const settings = await chatSettingsService.getSettings(ctx.chat.id.toString());

        // Attach settings to ctx for later use
        (ctx as any).chatSettings = settings;
      } catch (error) {
        logger.error('Failed to load chat settings', {
          chatId: ctx.chat.id,
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    return next();
  };
}
