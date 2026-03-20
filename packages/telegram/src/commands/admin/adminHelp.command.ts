import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import { getCommandRegistry } from '../registry.js';
import { formatSection, formatListItem, escapeHtml } from '../../utils/format.js';
import { logAuditEvent } from '@pai/core';

export const adminHelpCommandDefinition: CommandDefinition = {
  name: 'admin_help',
  description: 'Show admin commands and usage guide',
  usage: '/admin_help [topic]',
  scope: 'dm',
  guard: 'admin',
};

interface HelpTopic {
  title: string;
  commands: Array<{
    name: string;
    usage: string;
    description: string;
  }>;
}

const HELP_TOPICS: Record<string, HelpTopic> = {
  'provider': {
    title: 'Provider Management',
    commands: [
      { name: '/provider_set', usage: '<provider>', description: 'Set default provider (groq/openrouter/openai/anthropic)' },
      { name: '/model_set', usage: '<model>', description: 'Set model for current provider' },
      { name: '/apikey_set', usage: '<provider> <key>', description: 'Set encrypted API key' },
      { name: '/apikey_delete', usage: '<provider>', description: 'Remove API key' },
      { name: '/provider_status', usage: '', description: 'Show provider configuration' },
      { name: '/latency_mode', usage: '<ultra|balanced|quality>', description: 'Set latency mode' },
    ],
  },
  'persona': {
    title: 'Persona & Tone',
    commands: [
      { name: '/persona_set', usage: '<pai|sage|buddy|analyst>', description: 'Set bot persona' },
      { name: '/tone_set', usage: '<warm|concise|playful|serious>', description: 'Set response tone' },
    ],
  },
  'settings': {
    title: 'Chat Settings',
    commands: [
      { name: '/autoreply_on', usage: '', description: 'Enable auto-reply' },
      { name: '/autoreply_off', usage: '', description: 'Disable auto-reply' },
      { name: '/addadmin', usage: '<user>', description: 'Add chat admin' },
      { name: '/resetrate', usage: '<user>', description: 'Reset user rate limit' },
    ],
  },
  'memory': {
    title: 'Memory & Events',
    commands: [
      { name: '/memory_add', usage: '<content>', description: 'Add persistent memory' },
      { name: '/memory_list', usage: '[scope]', description: 'List memories (scope: global|chat|user)' },
      { name: '/memory_search', usage: '<query>', description: 'Search memories' },
      { name: '/memory_delete', usage: '<id>', description: 'Delete memory' },
      { name: '/events_last', usage: '[n]', description: 'Show recent events' },
      { name: '/events_resolve', usage: '<id>', description: 'Mark event resolved' },
    ],
  },
  'diagnostics': {
    title: 'Diagnostics',
    commands: [
      { name: '/diagnostics', usage: '', description: 'Provider and service status' },
      { name: '/healthcheck', usage: '', description: 'Detailed health report' },
      { name: '/selftest', usage: '', description: 'Run self-test diagnostics' },
      { name: '/settings', usage: '', description: 'Show current settings' },
    ],
  },
};

export async function handleAdminHelp(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim() || '';
  const registry = getCommandRegistry();

  // Log audit
  logAuditEvent({
    action: 'diagnostics_run',
    actorId: context.userId.toString(),
    actorUsername: context.username,
    chatId: context.chatId.toString(),
    details: { topic: args || 'all' },
    success: true,
  });

  // If specific topic requested
  if (args) {
    const topic = HELP_TOPICS[args.toLowerCase()];
    if (!topic) {
      const availableTopics = Object.keys(HELP_TOPICS).join(', ');
      return {
        success: false,
        response: `Unknown topic: ${args}\n\nAvailable topics: ${availableTopics}`,
      };
    }

    let text = formatSection(`${topic.title} Commands`);
    for (const cmd of topic.commands) {
      text += `\n<b>${cmd.name}</b>`;
      if (cmd.usage) text += ` ${escapeHtml(cmd.usage)}`;
      text += `\n   ${cmd.description}\n`;
    }

    return {
      success: true,
      response: text,
      replyTo: ctx.message?.message_id,
    };
  }

  // Show all topics
  let text = formatSection('🤖 Pai Admin Commands');
  text += '\n<b>Available Topics:</b>\n';

  const topicEmoji: Record<string, string> = {
    provider: '🔌',
    persona: '🎭',
    settings: '⚙️',
    memory: '🧠',
    diagnostics: '🔍',
  };

  for (const [key, topic] of Object.entries(HELP_TOPICS)) {
    const emoji = topicEmoji[key] || '📌';
    text += `\n${emoji} <b>${key}</b> - ${topic.title}`;
  }

  text += '\n\n<i>Use /admin_help &lt;topic&gt; for detailed help on a topic.</i>';

  // Also show admin-only regular commands
  const adminCommands = registry.getAdminCommands().filter(cmd => !cmd.hidden);

  if (adminCommands.length > 0) {
    text += formatSection('📋 All Admin Commands');
    for (const cmd of adminCommands) {
      text += `\n<b>/${cmd.name}</b>`;
      if (cmd.usage) text += ` ${escapeHtml(cmd.usage)}`;
      text += `\n   ${cmd.description}\n`;
    }
  }

  return {
    success: true,
    response: text,
    replyTo: ctx.message?.message_id,
  };
}

export const adminHelpCommand: Command = {
  ...adminHelpCommandDefinition,
  handler: handleAdminHelp,
};
