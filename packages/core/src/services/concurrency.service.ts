/**
 * Concurrency Controls Service
 * Rate limiting and concurrency management for busy groups
 */

interface RateLimitEntry {
  count: number;
  windowStart: number;
}

interface ChatConcurrencyConfig {
  maxConcurrent: number;        // Max concurrent responses per chat
  maxPerMinute: number;          // Max responses per minute per chat
  maxPerHour: number;            // Max responses per hour per chat
  cooldownMs: number;           // Min time between responses
  backoffMultiplier: number;     // Backoff on limit hit
}

const DEFAULT_CONCURRENCY_CONFIG: ChatConcurrencyConfig = {
  maxConcurrent: 2,
  maxPerMinute: 10,
  maxPerHour: 100,
  cooldownMs: 2000,
  backoffMultiplier: 1.5,
};

// In-memory tracking (would use Redis in production)
const chatConcurrentCount = new Map<string, number>();
const chatMinuteCount = new Map<string, RateLimitEntry>();
const chatHourCount = new Map<string, RateLimitEntry>();
const chatLastResponse = new Map<string, number>();
const chatBackoff = new Map<string, number>();

/**
 * Check if we can process a message for a chat
 */
export function canProcessMessage(
  chatId: number,
  config: Partial<ChatConcurrencyConfig> = {}
): { allowed: boolean; reason?: string; retryAfterMs?: number } {
  const fullConfig = { ...DEFAULT_CONCURRENCY_CONFIG, ...config };
  const key = String(chatId);

  const now = Date.now();

  // Check concurrent limit
  const currentConcurrent = chatConcurrentCount.get(key) || 0;
  if (currentConcurrent >= fullConfig.maxConcurrent) {
    return {
      allowed: false,
      reason: 'Too many concurrent responses',
      retryAfterMs: 5000,
    };
  }

  // Check per-minute limit
  const minuteEntry = chatMinuteCount.get(key);
  if (minuteEntry) {
    if (now - minuteEntry.windowStart < 60000) {
      if (minuteEntry.count >= fullConfig.maxPerMinute) {
        return {
          allowed: false,
          reason: 'Rate limit: max responses per minute reached',
          retryAfterMs: 60000 - (now - minuteEntry.windowStart),
        };
      }
    }
  }

  // Check per-hour limit
  const hourEntry = chatHourCount.get(key);
  if (hourEntry) {
    if (now - hourEntry.windowStart < 3600000) {
      if (hourEntry.count >= fullConfig.maxPerHour) {
        return {
          allowed: false,
          reason: 'Rate limit: max responses per hour reached',
          retryAfterMs: 3600000 - (now - hourEntry.windowStart),
        };
      }
    }
  }

  // Check cooldown
  const lastResponse = chatLastResponse.get(key) || 0;
  const backoff = chatBackoff.get(key) || 0;
  const effectiveCooldown = fullConfig.cooldownMs * Math.pow(fullConfig.backoffMultiplier, backoff);

  if (now - lastResponse < effectiveCooldown) {
    return {
      allowed: false,
      reason: 'Cooldown period active',
      retryAfterMs: effectiveCooldown - (now - lastResponse),
    };
  }

  return { allowed: true };
}

/**
 * Record that we're starting to process a message
 */
export function recordProcessingStart(chatId: number): void {
  const key = String(chatId);
  chatConcurrentCount.set(key, (chatConcurrentCount.get(key) || 0) + 1);
}

/**
 * Record that processing completed (success or failure)
 */
export function recordProcessingComplete(chatId: number): void {
  const key = String(chatId);
  const current = chatConcurrentCount.get(key) || 0;
  chatConcurrentCount.set(key, Math.max(0, current - 1));

  const now = Date.now();
  chatLastResponse.set(key, now);

  // Reset backoff on successful processing
  chatBackoff.delete(key);

  // Update minute count
  const minuteKey = `${key}:minute`;
  let minuteEntry = chatMinuteCount.get(key);
  if (!minuteEntry || now - minuteEntry.windowStart >= 60000) {
    chatMinuteCount.set(key, { count: 1, windowStart: now });
  } else {
    minuteEntry.count++;
  }

  // Update hour count
  let hourEntry = chatHourCount.get(key);
  if (!hourEntry || now - hourEntry.windowStart >= 3600000) {
    chatHourCount.set(key, { count: 1, windowStart: now });
  } else {
    hourEntry.count++;
  }
}

/**
 * Record that we hit a rate limit
 */
export function recordRateLimitHit(chatId: number): void {
  const key = String(chatId);
  const current = chatBackoff.get(key) || 0;
  chatBackoff.set(key, current + 1);
}

/**
 * Get current concurrency stats for a chat
 */
export function getChatConcurrencyStats(chatId: number): {
  currentConcurrent: number;
  lastMinuteCount: number;
  lastHourCount: number;
  lastResponseAt?: number;
  backoffLevel: number;
} {
  const key = String(chatId);
  const now = Date.now();

  const minuteEntry = chatMinuteCount.get(key);
  const hourEntry = chatHourCount.get(key);

  return {
    currentConcurrent: chatConcurrentCount.get(key) || 0,
    lastMinuteCount: minuteEntry && (now - minuteEntry.windowStart < 60000) ? minuteEntry.count : 0,
    lastHourCount: hourEntry && (now - hourEntry.windowStart < 3600000) ? hourEntry.count : 0,
    lastResponseAt: chatLastResponse.get(key) || undefined,
    backoffLevel: chatBackoff.get(key) || 0,
  };
}

/**
 * Reset concurrency state for a chat
 */
export function resetChatConcurrency(chatId: number): void {
  const key = String(chatId);
  chatConcurrentCount.delete(key);
  chatMinuteCount.delete(key);
  chatHourCount.delete(key);
  chatLastResponse.delete(key);
  chatBackoff.delete(key);
}

/**
 * Check if chat is in quiet period (no recent activity)
 */
export function isChatQuiet(chatId: number, quietThresholdMs: number = 300000): boolean {
  const key = String(chatId);
  const lastResponse = chatLastResponse.get(key);
  if (!lastResponse) return true;
  return Date.now() - lastResponse > quietThresholdMs;
}

/**
 * Get overall concurrency stats
 */
export function getOverallConcurrencyStats(): {
  totalConcurrent: number;
  activeChats: number;
  rateLimitedChats: number;
} {
  let totalConcurrent = 0;
  let rateLimitedChats = 0;

  for (const [key, count] of chatConcurrentCount) {
    totalConcurrent += count;
    if (count >= DEFAULT_CONCURRENCY_CONFIG.maxConcurrent) {
      rateLimitedChats++;
    }
  }

  return {
    totalConcurrent,
    activeChats: chatConcurrentCount.size,
    rateLimitedChats,
  };
}

/**
 * Acquire a global processing slot
 */
export function acquireGlobalSlot(): boolean {
  const stats = getOverallConcurrencyStats();
  const GLOBAL_MAX_CONCURRENT = 50;

  return stats.totalConcurrent < GLOBAL_MAX_CONCURRENT;
}

/**
 * Cleanup old entries (call periodically)
 */
export function cleanupConcurrencyState(): void {
  const now = Date.now();

  // Cleanup minute entries
  for (const [key, entry] of chatMinuteCount) {
    if (now - entry.windowStart > 120000) {
      chatMinuteCount.delete(key);
    }
  }

  // Cleanup hour entries
  for (const [key, entry] of chatHourCount) {
    if (now - entry.windowStart > 7200000) {
      chatHourCount.delete(key);
    }
  }
}
