import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from './command.types.js';

export const pingCommandDefinition: CommandDefinition = {
  name: 'ping',
  description: 'Check if Pai is responsive',
  usage: '/ping',
  scope: 'global',
  guard: 'none',
  cooldown: 10, // 10 second cooldown
};

export async function handlePing(ctx: Context, _context: CommandContext): Promise<CommandResult> {
  const start = Date.now();

  // Telegram latency is roughly the time between message.created_at and now
  const messageTime = ctx.message?.date ? ctx.message.date * 1000 : Date.now();
  const latency = Date.now() - messageTime;

  const response = `🏓 *Pong!*\n\nLatency: ${latency}ms\nUptime: ${process.uptime().toFixed(0)}s`;

  return {
    success: true,
    response,
    replyTo: ctx.message?.message_id,
  };
}

export const pingCommand: Command = {
  ...pingCommandDefinition,
  handler: handlePing,
};
