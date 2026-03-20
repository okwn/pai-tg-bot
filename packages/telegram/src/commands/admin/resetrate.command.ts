import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import { rateLimitService } from '../../services/rateLimit.service.js';

export const resetRateCommandDefinition: CommandDefinition = {
  name: 'resetrates',
  description: 'Reset rate limits for a user in this chat (admin only)',
  usage: '/resetrates <user_id>',
  scope: 'group',
  guard: 'admin',
};

export async function handleResetRates(ctx: Context, _context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim();

  if (!args) {
    return {
      success: false,
      response: 'Usage: /resetrates <user_id>\n\nExample: /resetrates 123456789',
    };
  }

  const targetUserId = parseInt(args.split(' ')[0], 10);

  if (isNaN(targetUserId)) {
    return {
      success: false,
      response: 'Invalid user ID. Please provide a numeric Telegram user ID.',
    };
  }

  await rateLimitService.resetRateLimit(ctx.chat.id, targetUserId);

  return {
    success: true,
    response: `Rate limits reset for user ${targetUserId}.`,
    replyTo: ctx.message?.message_id,
  };
}

export const resetRateCommand: Command = {
  ...resetRateCommandDefinition,
  handler: handleResetRates,
};
