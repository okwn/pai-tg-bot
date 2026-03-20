import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from './command.types.js';

export const aboutCommandDefinition: CommandDefinition = {
  name: 'about',
  description: 'About Pai',
  usage: '/about',
  scope: 'global',
  guard: 'none',
};

export async function handleAbout(ctx: Context, _context: CommandContext): Promise<CommandResult> {
  const response = `✨ *Pai - Your Group Assistant*

Built with:
• TypeScript + Node.js 22
• Fastify HTTP server
• grammY Telegram framework
• BullMQ job queue
• PostgreSQL + pgvector

I'm designed to be helpful, warm, and concise in group conversations. I can remember context, search history, and assist with various tasks.

Currently running in *webhook mode* for optimal performance.

_Built with ❤️_`;

  return {
    success: true,
    response,
    replyTo: ctx.message?.message_id,
  };
}

export const aboutCommand: Command = {
  ...aboutCommandDefinition,
  handler: handleAbout,
};
