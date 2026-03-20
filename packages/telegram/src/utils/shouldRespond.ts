import { Context } from 'grammy';
import { loadConfig } from '@pai/config';

export interface ShouldRespondContext {
  botUsername: string;
  isGroup: boolean;
  isAutoReplyEnabled: boolean;
  isMentioned: boolean;
  isRepliedTo: boolean;
  isCommand: boolean;
}

/**
 * Determine if Pai should respond to a message based on various triggers
 */
export function shouldRespond(ctx: ShouldRespondContext): boolean {
  const { isGroup, isMentioned, isRepliedTo, isCommand, isAutoReplyEnabled } = ctx;

  // In group chats: respond if mentioned, replied to, command, or auto-reply is enabled
  if (isGroup) {
    return isMentioned || isRepliedTo || isCommand || isAutoReplyEnabled;
  }

  // In DMs: respond to everything if auto-reply enabled, or all commands
  if (!isGroup) {
    return isAutoReplyEnabled || isCommand;
  }

  return false;
}

/**
 * Check if the bot was mentioned in the message text
 */
export function wasBotMentioned(text: string | undefined, botUsername: string): boolean {
  if (!text) return false;

  // Check for @username mention
  const mentionPattern = new RegExp(`@${botUsername}\\b`, 'i');
  return mentionPattern.test(text);
}

/**
 * Check if the message is a reply to the bot's message
 */
export function isReplyToBot(ctx: Context): boolean {
  const msg = ctx.message;
  if (!msg || !('reply_to_message' in msg)) return false;

  const replyTo = msg.reply_to_message;
  if (!replyTo) return false;

  // Check if the reply is to a message from the bot itself
  return replyTo.from?.id === ctx.me.id;
}

/**
 * Check if message is a command (starts with /)
 */
export function isCommandMessage(text: string | undefined): boolean {
  if (!text) return false;
  return text.startsWith('/');
}

/**
 * Check if this is a direct command to the bot (e.g., /command@botname)
 */
export function isDirectCommand(text: string | undefined, botUsername: string): boolean {
  if (!text) return false;

  // Match /command@botUsername pattern
  const directPattern = new RegExp(`^/(\\w+)@${botUsername}\\b`, 'i');
  return directPattern.test(text);
}

/**
 * Extract command name from message text
 */
export function extractCommand(text: string | undefined): string | null {
  if (!text) return null;

  // Match /command or /command@botname
  const match = text.match(/^\/(\w+)(?:@[\w]+)?(?:\s|$)/);
  return match ? match[1].toLowerCase() : null;
}

/**
 * Check if the chat is a group (supergroup or group)
 */
export function isGroupChat(ctx: Context): boolean {
  const chat = ctx.chat;
  return chat.type === 'group' || chat.type === 'supergroup';
}

/**
 * Check if the chat is a private DM
 */
export function isPrivateChat(ctx: Context): boolean {
  return ctx.chat.type === 'private';
}
