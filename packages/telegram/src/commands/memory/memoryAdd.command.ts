import { Context } from 'grammy';
import { memoryService } from '@pai/core';
import { chatSettingsService } from '../../services/chatSettings.service.js';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';

export const memoryAddCommandDefinition: CommandDefinition = {
  name: 'memory_add',
  description: 'Add a memory to remember',
  usage: '/memory_add <text> [-global]',
  scope: 'global',
  guard: 'none',
  aliases: ['remember', 'memadd'],
};

export async function handleMemoryAdd(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim() || '';

  if (!args) {
    return {
      success: false,
      response: 'Usage: /memory_add <text>\n\nExample: /memory_add Pai loves pizza',
    };
  }

  // Check for -global flag
  const isGlobal = args.includes('-global');
  const content = args.replace(/-global/g, '').trim();

  if (!content) {
    return {
      success: false,
      response: 'Please provide memory text to save.',
    };
  }

  // Determine scope
  let scope: 'chat' | 'user' | 'global' = 'chat';
  if (isGlobal && context.isGlobalAdmin) {
    scope = 'global';
  } else if (!context.isGroup) {
    scope = 'user';
  }

  try {
    const result = await memoryService.addMemory({
      content,
      scope,
      groupId: context.isGroup ? context.chatId : undefined,
      telegramUserId: context.userId.toString(),
      source: 'manual',
    });

    const scopeText = scope === 'global' ? 'globally' : scope === 'user' ? 'to your profile' : 'to this chat';

    return {
      success: true,
      response: `Got it! I'll remember ${scopeText}:\n\n"${content}"\n\nMemory #${result.id} saved.`,
    };
  } catch (error) {
    return {
      success: false,
      response: `Failed to save memory: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

export const memoryAddCommand: Command = {
  ...memoryAddCommandDefinition,
  handler: handleMemoryAdd,
};
