import { Context } from 'grammy';
import { loadConfig } from '@pai/config';
import type { Command, CommandContext, CommandResult, CommandDefinition } from './command.types.js';
import { chatSettingsService } from '../services/chatSettings.service.js';
import { rateLimitService } from '../services/rateLimit.service.js';
import { getQueue } from '@pai/jobs';
import { QUEUE_NAMES } from '@pai/jobs';

export const statusCommandDefinition: CommandDefinition = {
  name: 'status',
  description: 'Show bot status and chat settings',
  usage: '/status',
  scope: 'global',
  guard: 'none',
};

interface BotStatus {
  name: string;
  version: string;
  environment: string;
  uptime: number;
  memory: { used: number; total: number };
  provider: string;
  model: string;
}

interface ChatStatus {
  autoReply: boolean;
  mentionsOnly: boolean;
  rateLimit: number;
  cooldown: number;
  antiSpam: boolean;
}

export async function handleStatus(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const config = loadConfig();

  // Get bot status
  const botStatus: BotStatus = {
    name: config.bot.name,
    version: '0.1.0',
    environment: config.app.nodeEnv,
    uptime: Math.floor(process.uptime()),
    memory: {
      used: Math.floor(process.memoryUsage().heapUsed / 1024 / 1024),
      total: Math.floor(process.memoryUsage().heapTotal / 1024 / 1024),
    },
    provider: config.llmProvider,
    model: config.llmProvider === 'anthropic' ? config.anthropic.model : config.openai.model,
  };

  // Get chat settings
  let chatStatus: ChatStatus | null = null;
  let isAdmin = false;

  if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
    const settings = await chatSettingsService.getSettings(ctx.chat.id.toString());
    chatStatus = {
      autoReply: settings.autoReply,
      mentionsOnly: settings.mentionsOnly,
      rateLimit: settings.rateLimit,
      cooldown: settings.cooldownSeconds,
      antiSpam: settings.antiSpamEnabled,
    };
    isAdmin = await chatSettingsService.isAdmin(ctx.chat.id.toString(), context.userId.toString());
  }

  // Get queue stats
  let queueStats = null;
  const llmQueue = getQueue(QUEUE_NAMES.LLM_RESPONSE);
  if (llmQueue) {
    const counts = await llmQueue.getJobCounts();
    queueStats = {
      waiting: counts.waiting,
      active: counts.active,
      completed: counts.completed,
      failed: counts.failed,
    };
  }

  // Build status message
  let response = `📊 *${botStatus.name} Status*\n\n`;
  response += `*Version:* ${botStatus.version}\n`;
  response += `*Environment:* ${botStatus.environment}\n`;
  response += `*Uptime:* ${botStatus.uptime}s\n`;
  response += `*Memory:* ${botStatus.memory.used}MB / ${botStatus.memory.total}MB\n`;
  response += `*Provider:* ${botStatus.provider} (${botStatus.model})\n`;

  if (queueStats) {
    response += `\n*Queue Stats:*\n`;
    response += `  Waiting: ${queueStats.waiting}\n`;
    response += `  Active: ${queueStats.active}\n`;
    response += `  Completed: ${queueStats.completed}\n`;
    response += `  Failed: ${queueStats.failed}\n`;
  }

  if (chatStatus) {
    response += `\n*Chat Settings:*\n`;
    response += `  Auto-reply: ${chatStatus.autoReply ? '✅' : '❌'}\n`;
    response += `  Mentions only: ${chatStatus.mentionsOnly ? '✅' : '❌'}\n`;
    response += `  Rate limit: ${chatStatus.rateLimit}/min\n`;
    response += `  Cooldown: ${chatStatus.cooldown}s\n`;
    response += `  Anti-spam: ${chatStatus.antiSpam ? '✅' : '❌'}\n`;
    response += `  Your access: ${isAdmin ? '👑 Admin' : '👤 User'}\n`;
  }

  return {
    success: true,
    response,
    replyTo: ctx.message?.message_id,
  };
}

export const statusCommand: Command = {
  ...statusCommandDefinition,
  handler: handleStatus,
};
