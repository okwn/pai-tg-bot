import { Context } from 'grammy';
import { memoryService } from '@pai/core';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';

export const memoryDeleteCommandDefinition: CommandDefinition = {
  name: 'memory_delete',
  description: 'Delete a memory by ID',
  usage: '/memory_delete <id>',
  scope: 'global',
  guard: 'none',
  aliases: ['memdel', 'forget'],
};

export async function handleMemoryDelete(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim();

  if (!args) {
    return {
      success: false,
      response: 'Usage: /memory_delete <id>\n\nExample: /memory_delete 123',
    };
  }

  const memoryId = parseInt(args.split(' ')[0], 10);

  if (isNaN(memoryId)) {
    return {
      success: false,
      response: 'Invalid memory ID. Please provide a numeric ID.',
    };
  }

  // Check if user has permission to delete this memory
  // Admins can delete any, users can only delete their own
  const memory = await memoryService.getMemory(memoryId);

  if (!memory) {
    return {
      success: false,
      response: `Memory #${memoryId} not found.`,
    };
  }

  // Check permissions
  const canDelete =
    context.isGlobalAdmin ||
    memory.scope === 'global' ||
    (memory.scope === 'user' && memory.telegramUserId === context.userId.toString());

  if (!canDelete && context.isGroup) {
    const settings = await import('../../services/chatSettings.service.js').then(m => m.chatSettingsService);
    const isAdmin = await settings.isAdmin(context.chatId.toString(), context.userId.toString());
    if (!isAdmin) {
      return {
        success: false,
        response: 'You can only delete your own memories or memories in chats where you are an admin.',
      };
    }
  }

  try {
    await memoryService.deleteMemory(memoryId);

    return {
      success: true,
      response: `Memory #${memoryId} deleted.`,
    };
  } catch (error) {
    return {
      success: false,
      response: `Failed to delete memory: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

export const memoryDeleteCommand: Command = {
  ...memoryDeleteCommandDefinition,
  handler: handleMemoryDelete,
};
