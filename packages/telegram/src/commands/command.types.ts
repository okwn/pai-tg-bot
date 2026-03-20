import { Context } from 'grammy';

export type CommandScope = 'global' | 'group' | 'dm';
export type CommandGuard = 'none' | 'admin' | 'dm_only';

export interface CommandContext {
  chatId: number;
  userId: number;
  username?: string;
  isGroup: boolean;
  isAdmin: boolean;
  isGlobalAdmin: boolean;
}

export interface CommandResult {
  success: boolean;
  response?: string;
  error?: string;
  replyTo?: number; // message ID to reply to
}

export interface CommandDefinition {
  name: string;
  description: string;
  usage?: string;
  scope: CommandScope;
  guard: CommandGuard;
  cooldown?: number; // seconds
  rateLimit?: { limit: number; window: number }; // count per window
  aliases?: string[];
  hidden?: boolean; // don't show in help
}

export interface CommandHandler {
  execute(ctx: Context, context: CommandContext): Promise<CommandResult>;
}

export interface Command extends CommandDefinition {
  handler: CommandHandler;
}

/**
 * Check if command should run based on scope
 */
export function isCommandAllowed(command: CommandDefinition, isGroup: boolean, isDM: boolean): boolean {
  switch (command.scope) {
    case 'global':
      return true;
    case 'group':
      return isGroup;
    case 'dm':
      return isDM;
    default:
      return true;
  }
}

/**
 * Check if user has required guard level
 */
export function hasRequiredGuard(
  command: CommandDefinition,
  context: CommandContext
): { allowed: boolean; reason?: string } {
  switch (command.guard) {
    case 'admin':
      if (!context.isAdmin && !context.isGlobalAdmin) {
        return { allowed: false, reason: 'Admin access required' };
      }
      break;
    case 'dm_only':
      if (context.isGroup) {
        return { allowed: false, reason: 'This command is only available in DM' };
      }
      break;
  }
  return { allowed: true };
}
