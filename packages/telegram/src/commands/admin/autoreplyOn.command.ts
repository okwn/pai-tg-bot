/**
 * Auto-Reply On Command
 * /autoreply_on - Enable auto-reply in this chat
 */

import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import { chatSettingsService } from '../../services/chatSettings.service.js';

export const autoreplyOnCommandDefinition: CommandDefinition = {
  name: 'autoreply_on',
  description: 'Enable auto-reply in this chat (admin only)',
  usage: '/autoreply_on',
  scope: 'group',
  guard: 'admin',
  aliases: ['autoreply_on'],
};

export async function handleAutoreplyOn(ctx: Context, _context: CommandContext): Promise<CommandResult> {
  try {
    await chatSettingsService.setAutoReply(ctx.chat.id.toString(), true);

    return {
      success: true,
      response: '✓ Auto-reply enabled for this chat.',
      replyTo: ctx.message?.message_id,
    };
  } catch (error) {
    return {
      success: false,
      response: 'Failed to enable auto-reply. Please try again.',
    };
  }
}

export const autoreplyOnCommand: Command = {
  ...autoreplyOnCommandDefinition,
  handler: handleAutoreplyOn,
};
