/**
 * Sample Data for Pai
 * Seed memories and example configurations for demonstration
 */

import { memoryService } from './memory.service.js';
import { eventService } from './event.service.js';

export interface SampleMemory {
  content: string;
  scope: 'global' | 'chat' | 'user';
  importance: number;
  source: 'manual' | 'event' | 'auto_extracted';
}

export interface SampleEvent {
  title: string;
  description: string;
  eventType: 'decision' | 'deadline' | 'meeting' | 'announcement' | 'action_item' | 'question' | 'other';
  eventDate?: Date;
  deadlineDate?: Date;
  resolved: boolean;
}

/**
 * Sample global memories that provide context about Pai
 */
export const SAMPLE_GLOBAL_MEMORIES: Omit<SampleMemory, 'scope'>[] = [
  {
    content: 'Pai is a Telegram group assistant bot that helps manage conversations, remember important details, and track events.',
    importance: 5,
    source: 'manual',
  },
  {
    content: 'Pai supports multiple LLM providers including Groq (fast, free), OpenRouter, OpenAI, and Anthropic.',
    importance: 4,
    source: 'manual',
  },
  {
    content: 'Pai can extract events like decisions, deadlines, and meetings from conversation context.',
    importance: 3,
    source: 'manual',
  },
  {
    content: 'Use /help to see all available commands.',
    importance: 2,
    source: 'manual',
  },
];

/**
 * Sample chat memories for group chats
 */
export const SAMPLE_CHAT_MEMORIES: Omit<SampleMemory, 'scope'>[] = [
  {
    content: 'Weekly team sync is every Monday at 10am UTC.',
    importance: 5,
    source: 'event',
  },
  {
    content: 'Important decisions require at least 2 team members to agree.',
    importance: 4,
    source: 'decision',
  },
  {
    content: 'Use action items sparingly - only when something needs owner and deadline.',
    importance: 3,
    source: 'manual',
  },
];

/**
 * Sample user memories for personal context
 */
export const SAMPLE_USER_MEMORIES: Omit<SampleMemory, 'scope'>[] = [
  {
    content: 'The user prefers concise responses when possible.',
    importance: 3,
    source: 'auto_extracted',
  },
  {
    content: 'User is interested in productivity and automation topics.',
    importance: 2,
    source: 'auto_extracted',
  },
];

/**
 * Sample events for demonstration
 */
export const SAMPLE_EVENTS: Omit<SampleEvent, 'resolved'>[] = [
  {
    title: 'Q4 Planning Meeting',
    description: 'Quarterly planning session to review goals and set priorities for next quarter.',
    eventType: 'meeting',
    eventDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 1 week from now
  },
  {
    title: 'Deploy to Production',
    description: 'Release version 2.0 with new features and bug fixes.',
    eventType: 'deadline',
    deadlineDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), // 3 days from now
  },
  {
    title: 'Use pgvector for embeddings',
    description: 'Team agreed to use pgvector for semantic search instead of external service.',
    eventType: 'decision',
    eventDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
  },
];

/**
 * Seed sample data into the database
 */
export async function seedSampleData(options: {
  seedGlobal?: boolean;
  seedChat?: boolean;
  chatId?: number;
  seedUser?: boolean;
  userId?: string;
}): Promise<{
  globalMemories: number;
  chatMemories: number;
  userMemories: number;
  events: number;
}> {
  const {
    seedGlobal = true,
    seedChat = false,
    chatId,
    seedUser = false,
    userId,
  } = options;

  let globalMemories = 0;
  let chatMemories = 0;
  let userMemories = 0;
  let events = 0;

  // Seed global memories
  if (seedGlobal) {
    for (const mem of SAMPLE_GLOBAL_MEMORIES) {
      await memoryService.addMemory({
        ...mem,
        scope: 'global',
      });
      globalMemories++;
    }
  }

  // Seed chat memories
  if (seedChat && chatId) {
    for (const mem of SAMPLE_CHAT_MEMORIES) {
      await memoryService.addMemory({
        ...mem,
        scope: 'chat',
        groupId: chatId,
      });
      chatMemories++;
    }

    // Seed sample events
    for (const event of SAMPLE_EVENTS) {
      await eventService.createEvent({
        groupId: chatId,
        title: event.title,
        description: event.description,
        eventType: event.eventType,
        eventDate: event.eventDate,
        deadlineDate: event.deadlineDate,
      });
      events++;
    }
  }

  // Seed user memories
  if (seedUser && userId) {
    for (const mem of SAMPLE_USER_MEMORIES) {
      await memoryService.addMemory({
        ...mem,
        scope: 'user',
        telegramUserId: userId,
      });
      userMemories++;
    }
  }

  return { globalMemories, chatMemories, userMemories, events };
}
