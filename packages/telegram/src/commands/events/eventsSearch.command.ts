import { Context } from 'grammy';
import { eventService } from '@pai/core';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';

export const eventsSearchCommandDefinition: CommandDefinition = {
  name: 'events_search',
  description: 'Search events by keyword or similarity',
  usage: '/events_search <query>',
  scope: 'group',
  guard: 'none',
  aliases: ['eventsearch'],
};

const EVENT_EMOJI: Record<string, string> = {
  decision: '✅',
  deadline: '⏰',
  meeting: '📅',
  announcement: '📢',
  action_item: '📋',
  question: '❓',
  other: '📌',
};

const EVENT_TYPE_NAMES: Record<string, string> = {
  decision: 'Decision',
  deadline: 'Deadline',
  meeting: 'Meeting',
  announcement: 'Announcement',
  action_item: 'Action Item',
  question: 'Question',
  other: 'Event',
};

export async function handleEventsSearch(ctx: Context, context: CommandContext): Promise<CommandResult> {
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
      response: 'Usage: /events_search <query>\n\nExample: /events_search meeting next week',
    };
  }

  try {
    const events = await eventService.hybridSearchEvents({
      groupId: context.chatId,
      query: args,
      limit: 10,
    });

    if (events.length === 0) {
      return {
        success: true,
        response: `No events found matching "${args}".`,
      };
    }

    let response = `🔍 *Event search for:* "${args}"\n\n`;

    for (const event of events) {
      const emoji = EVENT_EMOJI[event.eventType] || '📌';
      const typeName = EVENT_TYPE_NAMES[event.eventType] || 'Event';
      const similarity = event.similarity ? ` (${Math.round(event.similarity * 100)}% match)` : '';

      response += `${emoji} *${event.title}*${similarity}\n`;
      response += `   Type: ${typeName}`;

      if (event.resolved) {
        response += ' ✅';
      }

      if (event.eventDate) {
        const date = new Date(event.eventDate);
        response += `\n   Date: ${date.toLocaleString()}`;
      }

      response += '\n\n';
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

export const eventsSearchCommand: Command = {
  ...eventsSearchCommandDefinition,
  handler: handleEventsSearch,
};
