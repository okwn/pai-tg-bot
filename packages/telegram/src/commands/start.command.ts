import { Context } from 'grammy';
import { loadConfig } from '@pai/config';
import type { Command, CommandContext, CommandResult, CommandDefinition } from './command.types.js';
import { chatSettingsService } from '../services/chatSettings.service.js';

export const startCommandDefinition: CommandDefinition = {
  name: 'start',
  description: 'Start using Pai',
  usage: '/start',
  scope: 'global',
  guard: 'none',
  hidden: false,
};

export async function handleStart(ctx: Context, _context: CommandContext): Promise<CommandResult> {
  const config = loadConfig();

  // Get or create group if in group chat
  if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
    await chatSettingsService.getSettings(ctx.chat.id.toString());
  }

  const response = `Hey there! I'm ${config.bot.name} 👋

I'm here to help in group chats. Here's what I can do:
• Answer questions
• Help with tasks
• Search through chat history

To get started, mention me with @${ctx.me.username} in a group, or just ask me anything!

Use /help to see all available commands.`;

  return {
    success: true,
    response,
    replyTo: ctx.message?.message_id,
  };
}

export const startCommand: Command = {
  ...startCommandDefinition,
  handler: handleStart,
};
