// Structured logging for Telegram updates

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogContext {
  updateId?: number;
  chatId?: number | string;
  userId?: number;
  messageId?: number;
  command?: string;
  [key: string]: unknown;
}

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context: LogContext;
}

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

class TelegramLogger {
  private minLevel: LogLevel;

  constructor(minLevel: LogLevel = 'info') {
    this.minLevel = minLevel;
  }

  private shouldLog(level: LogLevel): boolean {
    return LOG_LEVELS[level] >= LOG_LEVELS[this.minLevel];
  }

  private formatEntry(entry: LogEntry): string {
    const { timestamp, level, message, context } = entry;
    const contextStr = Object.keys(context).length > 0 ? ` ${JSON.stringify(context)}` : '';
    return `[${timestamp}] [${level.toUpperCase()}] ${message}${contextStr}`;
  }

  private log(level: LogLevel, message: string, context: LogContext = {}): void {
    if (!this.shouldLog(level)) return;

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      context,
    };

    const formatted = this.formatEntry(entry);

    if (level === 'error') {
      console.error(formatted);
    } else if (level === 'warn') {
      console.warn(formatted);
    } else {
      console.log(formatted);
    }
  }

  debug(message: string, context?: LogContext): void {
    this.log('debug', message, context);
  }

  info(message: string, context?: LogContext): void {
    this.log('info', message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.log('warn', message, context);
  }

  error(message: string, context?: LogContext): void {
    this.log('error', message, context);
  }

  // Specific Telegram update logging
  updateReceived(updateId: number, updateType: string): void {
    this.info(`Telegram update received`, { updateId, updateType });
  }

  messageReceived(chatId: number, userId: number, messageId: number, text?: string): void {
    this.info(`Message received`, { chatId, userId, messageId, text: text?.substring(0, 50) });
  }

  commandReceived(command: string, chatId: number, userId: number): void {
    this.info(`Command received: /${command}`, { chatId, userId, command });
  }

  commandExecuted(command: string, chatId: number, durationMs: number): void {
    this.info(`Command executed: /${command}`, { chatId, command, durationMs });
  }

  commandFailed(command: string, error: string): void {
    this.error(`Command failed: /${command}`, { command, error });
  }

  responseSent(chatId: number, messageId: number, responseLength: number): void {
    this.debug(`Response sent`, { chatId, messageId, responseLength });
  }

  rateLimited(chatId: number, userId: number, command: string): void {
    this.warn(`Rate limited`, { chatId, userId, command });
  }

  accessDenied(chatId: number, userId: number, reason: string): void {
    this.warn(`Access denied`, { chatId, userId, reason });
  }

  webhookSet(url: string): void {
    this.info(`Webhook set`, { url });
  }

  webhookError(error: string): void {
    this.error(`Webhook error`, { error });
  }
}

export const logger = new TelegramLogger(
  (process.env.LOG_LEVEL as LogLevel) || 'info'
);
