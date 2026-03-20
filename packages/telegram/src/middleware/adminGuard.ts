import { Context, NextFunction } from 'grammy';
import { chatSettingsService } from '../services/chatSettings.service.js';
import { logger } from '../utils/logger.js';
import { isPrivateChat } from '../utils/shouldRespond.js';

export interface AdminGuardConfig {
  globalAdmins?: string[]; // from env BOT_ADMIN_IDS
}

/**
 * Admin guard middleware
 * Restricts access to commands to chat admins or global admins
 */
export function adminGuard(config?: AdminGuardConfig) {
  return async (ctx: Context, next: NextFunction): Promise<void> => {
    const userId = ctx.from?.id?.toString();
    const chatId = ctx.chat.id.toString();

    if (!userId) {
      return next();
    }

    // Check global admin
    const globalAdmins = config?.globalAdmins || process.env.BOT_ADMIN_IDS?.split(',') || [];
    const isGlobalAdmin = globalAdmins.includes(userId);

    if (isGlobalAdmin) {
      return next();
    }

    // Check chat admin (for group chats)
    if (!isPrivateChat(ctx)) {
      const isChatAdmin = await chatSettingsService.isAdmin(chatId, userId);

      if (!isChatAdmin) {
        logger.accessDenied(ctx.chat.id, ctx.from?.id || 0, 'admin_required');
        await ctx.reply('👑 This command is only available to admins.');
        return;
      }
    }

    return next();
  };
}

/**
 * Check if user is admin (utility for use in commands)
 */
export async function isUserAdmin(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id?.toString();
  if (!userId) return false;

  const globalAdmins = process.env.BOT_ADMIN_IDS?.split(',') || [];
  if (globalAdmins.includes(userId)) return true;

  if (!isPrivateChat(ctx)) {
    return chatSettingsService.isAdmin(ctx.chat.id.toString(), userId);
  }

  return false;
}
