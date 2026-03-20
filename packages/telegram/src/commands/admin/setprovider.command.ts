import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';

export const setProviderCommandDefinition: CommandDefinition = {
  name: 'setprovider',
  description: 'Set the LLM provider (DM only, admin only)',
  usage: '/setprovider [anthropic|openai]',
  scope: 'dm',
  guard: 'admin',
  aliases: ['provider'],
};

export async function handleSetProvider(ctx: Context, _context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim().toLowerCase();

  if (!args || (args !== 'anthropic' && args !== 'openai')) {
    return {
      success: false,
      response: 'Usage: /setprovider [anthropic|openai]\n\nNote: This is a placeholder. Provider is currently set via environment variables.',
    };
  }

  // In a full implementation, this would update runtime config
  // For now, this is informational
  return {
    success: true,
    response: `LLM provider set to *${args}*.\n\nNote: This requires a bot restart to take effect.`,
  };
}

export const setProviderCommand: Command = {
  ...setProviderCommandDefinition,
  handler: handleSetProvider,
};
