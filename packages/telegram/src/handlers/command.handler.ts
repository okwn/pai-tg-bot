import { Context, NextFunction } from 'grammy';
import { getCommandRegistry, executeCommand, isCommandAllowed, hasRequiredGuard } from '../commands/command.types.js';
import { chatSettingsService } from '../services/chatSettings.service.js';
import { rateLimitService } from '../services/rateLimit.service.js';
import { logger } from '../utils/logger.js';
import {
  extractCommand,
  isDirectCommand,
  isGroupChat,
  isPrivateChat,
} from '../utils/shouldRespond.js';

export interface CommandContext {
  chatId: number;
  userId: number;
  username?: string;
  isGroup: boolean;
  isAdmin: boolean;
  isGlobalAdmin: boolean;
}

/**
 * Build command context from ctx
 */
async function buildCommandContext(ctx: Context): Promise<CommandContext> {
  const userId = ctx.from?.id || 0;
  const chatId = ctx.chat.id;
  const username = ctx.from?.username;
  const isGroup = isGroupChat(ctx);
  const isDM = isPrivateChat(ctx);

  // Check admin status
  const globalAdmins = process.env.BOT_ADMIN_IDS?.split(',') || [];
  const isGlobalAdmin = globalAdmins.includes(userId.toString());

  let isAdmin = isGlobalAdmin;
  if (isGroup && !isGlobalAdmin) {
    isAdmin = await chatSettingsService.isAdmin(chatId.toString(), userId.toString());
  }

  return {
    chatId,
    userId,
    username,
    isGroup,
    isAdmin,
    isGlobalAdmin,
  };
}

/**
 * Main command handler
 * Handles all command messages
 */
export async function commandHandler(ctx: Context, next: NextFunction): Promise<void> {
  const text = ctx.message?.text;
  if (!text) return next();

  const commandName = extractCommand(text);
  if (!commandName) return next();

  // Check if this is a direct command to this bot
  const isDirect = isDirectCommand(text, ctx.me.username);
  const isGroup = isGroupChat(ctx);

  // In groups, require direct mentions for commands (unless admin)
  if (isGroup && !isDirect) {
    const commandContext = await buildCommandContext(ctx);
    if (!commandContext.isAdmin) {
      // Not a direct command and not admin, skip
      return next();
    }
  }

  const registry = getCommandRegistry();
  const command = registry.getCommand(commandName);

  if (!command) {
    // Unknown command, skip
    return next();
  }

  // Check scope
  if (!isCommandAllowed(command, isGroup, isPrivateChat(ctx))) {
    logger.debug(`Command /${commandName} not allowed in this context`, {
      chatId: ctx.chat.id,
      scope: command.scope,
    });
    return next();
  }

  // Check guard
  const commandContext = await buildCommandContext(ctx);
  const guardResult = hasRequiredGuard(command, commandContext);

  if (!guardResult.allowed) {
    logger.accessDenied(ctx.chat.id, ctx.from?.id || 0, guardResult.reason || 'access_denied');
    await ctx.reply(guardResult.reason || 'Access denied');
    return;
  }

  // Check cooldown if command has one
  if (command.cooldown && command.cooldown > 0) {
    const isOnCooldown = await rateLimitService.isOnCooldown(
      ctx.chat.id,
      ctx.from?.id || 0,
      command.name
    );

    if (isOnCooldown) {
      const remaining = await rateLimitService.getCooldownRemaining(
        ctx.chat.id,
        ctx.from?.id || 0,
        command.name
      );
      await ctx.reply(`Please wait ${remaining}s before using this command again.`);
      return;
    }

    // Set cooldown
    await rateLimitService.setCooldown(
      ctx.chat.id,
      ctx.from?.id || 0,
      command.name,
      command.cooldown
    );
  }

  // Execute command
  const startTime = Date.now();
  logger.commandReceived(command.name, ctx.chat.id, ctx.from?.id || 0);

  try {
    const result = await executeCommand(ctx, command.name, commandContext);
    const duration = Date.now() - startTime;

    logger.commandExecuted(command.name, ctx.chat.id, duration);

    if (result.success && result.response) {
      await ctx.reply(result.response, {
        reply_to_message_id: result.replyTo || ctx.message?.message_id,
        parse_mode: 'Markdown',
      });
    } else if (!result.success && result.response) {
      await ctx.reply(result.response, {
        reply_to_message_id: ctx.message?.message_id,
      });
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.commandFailed(command.name, errorMessage);
    await ctx.reply(`Something went wrong: ${errorMessage}`);
  }
}
