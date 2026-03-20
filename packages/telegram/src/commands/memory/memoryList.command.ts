import { Context } from 'grammy';
import { memoryService } from '@pai/core';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import { formatSection, formatListItem, formatTimeAgo, escapeHtml, truncate } from '../../utils/format.js';

export const memoryListCommandDefinition: CommandDefinition = {
  name: 'memory_list',
  description: 'List saved memories',
  usage: '/memory_list [scope]',
  scope: 'global',
  guard: 'none',
  aliases: ['memories', 'memlist'],
};

export async function handleMemoryList(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim() || '';
  const scopeArg = args.split(' ')[0]?.toLowerCase();

  // Determine scope
  let scope: 'chat' | 'user' | 'global' = 'chat';
  if (scopeArg === 'global' && context.isGlobalAdmin) {
    scope = 'global';
  } else if (scopeArg === 'user') {
    scope = 'user';
  } else if (!context.isGroup) {
    scope = 'user';
  }

  try {
    let result;
    if (scope === 'global') {
      result = await memoryService.listGlobalMemories(20);
    } else if (scope === 'user') {
      result = await memoryService.listUserMemories(context.userId.toString(), undefined, 20);
    } else {
      // Get group ID from chat
      result = await memoryService.listChatMemories(context.chatId, 20);
    }

    if (result.memories.length === 0) {
      return {
        success: true,
        response: `🧠 No memories ${scope === 'global' ? 'globally' : scope === 'user' ? 'for your profile' : 'in this chat'} yet.\n\nUse /memory_add to add one!`,
      };
    }

    const scopeLabel = scope === 'global' ? '🌐 Global' : scope === 'user' ? '👤 Your Profile' : '💬 This Chat';

    let text = formatSection(`🧠 Memories — ${scopeLabel}`);
    text += `Showing ${result.memories.length} of ${result.total} memories\n`;

    for (const mem of result.memories) {
      const truncated = truncate(mem.content, 150);
      const timeAgo = formatTimeAgo(new Date(mem.createdAt));

      // Memory card
      text += `\n┌──────────────────────────────`;
      text += `\n│ 🆔 #${mem.id}`;
      text += `\n│`;
      text += `\n│ ${escapeHtml(truncated)}`;
      text += `\n│`;
      text += `\n│ 📅 ${timeAgo}`;
      if (mem.importance > 1) {
        text += ` • ${'⭐'.repeat(Math.min(mem.importance, 5))}`;
      }
      text += ` • Source: ${mem.source}`;
      text += `\n└──────────────────────────────`;
    }

    text += `\n\n_Page 1 • ${result.total} total_`;

    return {
      success: true,
      response: text,
      replyTo: ctx.message?.message_id,
    };
  } catch (error) {
    return {
      success: false,
      response: `❌ Failed to list memories: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

export const memoryListCommand: Command = {
  ...memoryListCommandDefinition,
  handler: handleMemoryList,
};
