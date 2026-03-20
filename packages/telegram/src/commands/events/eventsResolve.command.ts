import { Context } from 'grammy';
import { eventService } from '@pai/core';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';

export const eventsResolveCommandDefinition: CommandDefinition = {
  name: 'events_resolve',
  description: 'Mark an event as resolved',
  usage: '/events_resolve <id>',
  scope: 'group',
  guard: 'none',
  aliases: ['resolve'],
};

export async function handleEventsResolve(ctx: Context, context: CommandContext): Promise<CommandResult> {
  if (context.isGroup) {
    return {
      success: false,
      response: 'This command is only available in group chats.',
    };
  }

  const args = ctx.match?.input?.trim() || '';

  if (!args) {
    return {
      success: false,
      response: 'Usage: /events_resolve <id>\n\nExample: /events_resolve 123',
    };
  }

  const eventId = parseInt(args.split(' ')[0], 10);

  if (isNaN(eventId)) {
    return {
      success: false,
      response: 'Invalid event ID. Please provide a numeric ID.',
    };
  }

  try {
    const event = await eventService.getEvent(eventId);

    if (!event) {
      return {
        success: false,
        response: `Event #${eventId} not found.`,
      };
    }

    if (event.resolved) {
      return {
        success: true,
        response: `Event #${eventId} is already marked as resolved.`,
      };
    }

    await eventService.resolveEvent(eventId, context.userId.toString());

    return {
      success: true,
      response: `✅ Event #${eventId} marked as resolved:\n\n*${event.title}*`,
    };
  } catch (error) {
    return {
      success: false,
      response: `Failed to resolve event: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

export const eventsResolveCommand: Command = {
  ...eventsResolveCommandDefinition,
  handler: handleEventsResolve,
};
