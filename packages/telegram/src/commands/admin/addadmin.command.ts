import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import { chatSettingsService } from '../../services/chatSettings.service.js';

export const addAdminCommandDefinition: CommandDefinition = {
  name: 'addadmin',
  description: 'Add an admin for this chat',
  usage: '/addadmin <user_id>',
  scope: 'group',
  guard: 'admin',
};

export async function handleAddAdmin(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim();

  if (!args) {
    return {
      success: false,
      response: 'Usage: /addadmin <user_id>\n\nExample: /addadmin 123456789',
    };
  }

  const targetUserId = args.replace(/@/g, '').split(' ')[0];

  if (!/^\d+$/.test(targetUserId)) {
    return {
      success: false,
      response: 'Invalid user ID. Please provide a numeric Telegram user ID.',
    };
  }

  await chatSettingsService.addAdmin(ctx.chat.id.toString(), targetUserId);

  return {
    success: true,
    response: `User ${targetUserId} has been added as an admin for this chat.`,
    replyTo: ctx.message?.message_id,
  };
}

export const addAdminCommand: Command = {
  ...addAdminCommandDefinition,
  handler: handleAddAdmin,
};
