import { Context, NextFunction } from 'grammy';
import { isPrivateChat } from '../utils/shouldRespond.js';
import { logger } from '../utils/logger.js';

/**
 * DM-only guard middleware
 * Restricts commands to private chats only
 */
export function dmOnly() {
  return async (ctx: Context, next: NextFunction): Promise<void> => {
    if (!isPrivateChat(ctx)) {
      logger.accessDenied(ctx.chat.id, ctx.from?.id || 0, 'dm_only');
      await ctx.reply('This command is only available in private messages.');
      return;
    }

    return next();
  };
}
