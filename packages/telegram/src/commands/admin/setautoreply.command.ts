import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from './command.types.js';
import { chatSettingsService } from '../../services/chatSettings.service.js';

export const setAutoReplyCommandDefinition: CommandDefinition = {
  name: 'setautoreply',
  description: 'Enable/disable auto-reply in this chat',
  usage: '/setautoreply [on|off]',
  scope: 'group',
  guard: 'admin',
  aliases: ['autoreply'],
};

export async function handleSetAutoReply(ctx: Context, _context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim().toLowerCase();

  if (!args || (args !== 'on' && args !== 'off')) {
    return {
      success: false,
      response: 'Usage: /setautoreply [on|off]',
    };
  }

  const enabled = args === 'on';
  await chatSettingsService.setAutoReply(ctx.chat.id.toString(), enabled);

  return {
    success: true,
    response: `Auto-reply ${enabled ? 'enabled' : 'disabled'} for this chat.`,
    replyTo: ctx.message?.message_id,
  };
}

export const setAutoReplyCommand: Command = {
  ...setAutoReplyCommandDefinition,
  handler: handleSetAutoReply,
};
