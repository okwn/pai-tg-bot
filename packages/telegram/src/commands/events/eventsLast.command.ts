import { Context } from 'grammy';
import { eventService } from '@pai/core';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import { formatSection, formatTimeAgo, escapeHtml, truncate } from '../../utils/format.js';

export const eventsLastCommandDefinition: CommandDefinition = {
  name: 'events_last',
  description: 'Get last N events from the chat',
  usage: '/events_last [n]',
  scope: 'group',
  guard: 'none',
  aliases: ['events', 'lastevents'],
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

export async function handleEventsLast(ctx: Context, context: CommandContext): Promise<CommandResult> {
  if (context.isGroup) {
    return {
      success: false,
      response: 'This command is only available in group chats.',
    };
  }

  const args = ctx.match?.input?.trim() || '';
  const n = parseInt(args.split(' ')[0], 10) || 5;

  if (n < 1 || n > 20) {
    return {
      success: false,
      response: 'Please specify a number between 1 and 20.',
    };
  }

  try {
    const events = await eventService.getLastEvents(context.chatId, n);

    if (events.length === 0) {
      return {
        success: true,
        response: '📅 No events recorded in this chat yet.\n\nI can automatically extract events like decisions, deadlines, and meetings from messages.',
      };
    }

    let text = formatSection(`📅 Recent Events — Last ${events.length}`);
    text += '\n';

    for (const event of events) {
      const emoji = EVENT_EMOJI[event.eventType] || '📌';
      const typeName = EVENT_TYPE_NAMES[event.eventType] || 'Event';
      const statusIcon = event.resolved ? '✅' : '⏳';

      // Event card
      text += `\n┌──────────────────────────────`;
      text += `\n│ ${emoji} ${statusIcon} <b>${escapeHtml(truncate(event.title, 40))}</b>`;
      text += `\n│`;
      text += `\n│ 📌 Type: ${typeName}`;
      text += `\n│ 📅 Created: ${formatTimeAgo(new Date(event.createdAt))}`;

      if (event.eventDate) {
        const eventDate = new Date(event.eventDate);
        text += `\n│ 📆 Event: ${eventDate.toLocaleDateString()} ${eventDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      }

      if (event.deadlineDate) {
        const deadline = new Date(event.deadlineDate);
        text += `\n│ ⏰ Deadline: ${deadline.toLocaleDateString()} ${deadline.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      }

      if (event.description) {
        text += `\n│`;
        text += `\n│ ${escapeHtml(truncate(event.description, 100))}`;
      }

      text += `\n│`;
      text += `\n│ 🆔 Event #${event.id} • ${event.resolved ? 'Resolved' : 'Pending'}`;
      text += `\n└──────────────────────────────`;
    }

    text += `\n\n_Page 1 of ${events.length} • /events_resolve &lt;id&gt; to mark resolved_`;

    return {
      success: true,
      response: text,
      replyTo: ctx.message?.message_id,
    };
  } catch (error) {
    return {
      success: false,
      response: `❌ Failed to get events: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

export const eventsLastCommand: Command = {
  ...eventsLastCommandDefinition,
  handler: handleEventsLast,
};
