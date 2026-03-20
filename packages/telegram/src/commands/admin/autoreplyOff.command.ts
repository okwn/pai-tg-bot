/**
 * Auto-Reply Off Command
 * /autoreply_off - Disable auto-reply in this chat
 */

import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import { chatSettingsService } from '../../services/chatSettings.service.js';

export const autoreplyOffCommandDefinition: CommandDefinition = {
  name: 'autoreply_off',
  description: 'Disable auto-reply in this chat (admin only)',
  usage: '/autoreply_off',
  scope: 'group',
  guard: 'admin',
  aliases: ['autoreply_off'],
};

export async function handleAutoreplyOff(ctx: Context, _context: CommandContext): Promise<CommandResult> {
  try {
    await chatSettingsService.setAutoReply(ctx.chat.id.toString(), false);

    return {
      success: true,
      response: '✓ Auto-reply disabled for this chat.',
      replyTo: ctx.message?.message_id,
    };
  } catch (error) {
    return {
      success: false,
      response: 'Failed to disable auto-reply. Please try again.',
    };
  }
}

export const autoreplyOffCommand: Command = {
  ...autoreplyOffCommandDefinition,
  handler: handleAutoreplyOff,
};
