import { Context } from 'grammy';
import { memoryService } from '@pai/core';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';

export const memorySearchCommandDefinition: CommandDefinition = {
  name: 'memory_search',
  description: 'Search memories semantically',
  usage: '/memory_search <query>',
  scope: 'global',
  guard: 'none',
  aliases: ['memsearch', 'recall'],
};

export async function handleMemorySearch(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim() || '';

  if (!args) {
    return {
      success: false,
      response: 'Usage: /memory_search <query>\n\nExample: /memory_search favorite food',
    };
  }

  try {
    const results = await memoryService.retrieveForContext({
      groupId: context.chatId,
      telegramUserId: context.userId.toString(),
      query: args,
      limit: 10,
    });

    if (results.length === 0) {
      return {
        success: true,
        response: `No memories found matching "${args}".`,
      };
    }

    let response = `🔍 *Search results for:* "${args}"\n\n`;

    for (const mem of results) {
      const similarity = mem.similarity
        ? ` (${Math.round((mem.similarity) * 100)}% match)`
        : '';
      response += `• ${mem.content}\n`;
      response += `_${mem.scope} • ${new Date(mem.createdAt).toLocaleDateString()}${similarity}_\n\n`;
    }

    return {
      success: true,
      response,
    };
  } catch (error) {
    return {
      success: false,
      response: `Search failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

export const memorySearchCommand: Command = {
  ...memorySearchCommandDefinition,
  handler: handleMemorySearch,
};
