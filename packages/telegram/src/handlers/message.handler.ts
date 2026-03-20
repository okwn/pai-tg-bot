import { Context, NextFunction } from 'grammy';
import { GroupService, MessageService } from '@pai/core';
import { chatSettingsService } from '../services/chatSettings.service.js';
import { logger } from '../utils/logger.js';
import {
  wasBotMentioned,
  isReplyToBot,
  isCommandMessage,
  isGroupChat,
  isPrivateChat,
  shouldRespond,
} from '../utils/shouldRespond.js';
import { getQueue, QUEUE_NAMES, type LLMResponseJobData } from '@pai/jobs';
import { loadConfig } from '@pai/config';
import { getDb } from '@pai/db';
import { jobs } from '@pai/db';

const groupService = new GroupService();
const messageService = new MessageService();

/**
 * Check if we should queue a message for LLM processing
 */
async function shouldQueueMessage(ctx: Context): Promise<boolean> {
  const message = ctx.message;
  if (!message || !('text' in message) || !message.text) {
    return false;
  }

  const isGroup = isGroupChat(ctx);
  const text = message.text;
  const botUsername = ctx.me.username();

  // Get chat settings
  const settings = await chatSettingsService.getSettings(ctx.chat.id.toString());

  // Determine triggers
  const isMentioned = wasBotMentioned(text, botUsername);
  const isReplied = isReplyToBot(ctx);
  const isCommand = isCommandMessage(text);
  const isAutoReplyEnabled = settings.autoReply;

  // Use the shouldRespond logic
  return shouldRespond({
    botUsername,
    isGroup,
    isAutoReplyEnabled,
    isMentioned,
    isReplied,
    isCommand,
  });
}

/**
 * Queue LLM response for async processing
 */
async function queueLLMResponse(groupId: number, context: { userId?: string; userName?: string }): Promise<void> {
  const queue = getQueue(QUEUE_NAMES.LLM_RESPONSE);
  if (!queue) {
    logger.error('LLM Response queue not available');
    return;
  }

  // Get recent messages for context
  const recentMessages = await messageService.getGroupMessages(groupId, 10);
  const config = loadConfig();

  // Format messages for LLM (reverse to get chronological order)
  const messages = recentMessages
    .reverse()
    .map(m => ({
      role: m.role as 'user' | 'assistant' | 'system',
      content: m.content,
    }));

  // Add system prompt with persona
  const systemPrompt = {
    role: 'system' as const,
    content: `You are ${config.bot.name}, a helpful AI assistant in a group chat.
Be concise, friendly, and helpful. Respond in the same language as the user's message.
Avoid robotic AI disclaimers like "As an AI..." or "I am an AI...".`,
  };

  const allMessages = [systemPrompt, ...messages];

  // Create job record in DB
  const db = getDb();
  const [jobRecord] = await db
    .insert(jobs)
    .values({
      type: 'llm-response',
      status: 'pending',
      payload: JSON.stringify({ groupId, messages: allMessages, context }),
    })
    .returning();

  // Add job to queue
  const jobData: LLMResponseJobData = {
    type: 'llm-response',
    jobId: jobRecord.id.toString(),
    groupId,
    messages: allMessages,
    context,
  };

  await queue.add('llm-response', jobData, {
    jobId: jobRecord.id.toString(),
  });

  logger.info(`Queued LLM response job ${jobRecord.id} for group ${groupId}`);
}

/**
 * Main message handler
 * Handles non-command messages
 */
export async function messageHandler(ctx: Context, next: NextFunction): Promise<void> {
  const message = ctx.message;
  if (!message || !('text' in message) || !message.text) {
    return next();
  }

  // Skip if it's a command (command handler will deal with it)
  if (isCommandMessage(message.text) && message.text.startsWith('/')) {
    return next();
  }

  const chatId = message.chat.id;
  const userId = message.from?.id;
  const text = message.text;

  logger.messageReceived(chatId, userId || 0, message.message_id, text);

  // Get or create the group
  const group = await groupService.getOrCreateGroup(
    chatId.toString(),
    'chat' in message.chat ? message.chat.title : undefined
  );

  // Store the incoming message
  await messageService.createMessage({
    groupId: group.id,
    telegramMessageId: message.message_id.toString(),
    role: 'user',
    content: text,
    metadata: JSON.stringify({
      userId: message.from?.id,
      userName: message.from?.username || message.from?.first_name,
      chatType: message.chat.type,
    }),
  });

  // Check if we should respond
  const shouldProcess = await shouldQueueMessage(ctx);

  if (shouldProcess) {
    await queueLLMResponse(group.id, {
      userId: message.from?.id.toString(),
      userName: message.from?.username || message.from?.first_name,
    });
  }

  return next();
}
