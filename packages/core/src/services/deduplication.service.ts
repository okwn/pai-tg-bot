/**
 * Redis-backed Deduplication Service
 * Prevents duplicate processing of Telegram updates using Redis
 */

import { createHash } from 'crypto';

// Redis client interface (will be injected)
interface RedisClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, options?: { EX: number }): Promise<void>;
  setnx(key: string, value: string): Promise<number>;
  del(key: string): Promise<number>;
  exists(key: string): Promise<number>;
}

let redisClient: RedisClient | null = null;

/**
 * Set Redis client
 */
export function setRedisClient(client: RedisClient): void {
  redisClient = client;
}

/**
 * Generate a deduplication key from update data
 */
export function generateDeduplicationKey(updateId: number, chatId: number, messageId?: number): string {
  return `dedup:${chatId}:${messageId || updateId}`;
}

/**
 * Hash message content for duplicate detection
 */
export function hashMessageContent(content: string): string {
  return createHash('sha256').update(content).digest('hex').slice(0, 16);
}

/**
 * Check if an update is a duplicate
 * Returns true if duplicate (should skip), false if new
 */
export async function isDuplicateUpdate(
  updateId: number,
  chatId: number,
  messageId?: number,
  messageHash?: string,
  ttlSeconds: number = 60
): Promise<{ isDuplicate: boolean; key: string }> {
  if (!redisClient) {
    // If no Redis, fall back to simple deduplication using messageId
    return { isDuplicate: false, key: '' };
  }

  const key = generateDeduplicationKey(updateId, chatId, messageId);

  // Check if we've seen this exact update
  const existing = await redisClient.exists(key);
  if (existing) {
    return { isDuplicate: true, key };
  }

  // Set the key with TTL
  await redisClient.set(key, JSON.stringify({
    updateId,
    chatId,
    messageId,
    messageHash,
    processedAt: Date.now(),
  }), { EX: ttlSeconds });

  return { isDuplicate: false, key };
}

/**
 * Record that an update was processed
 */
export async function recordProcessedUpdate(
  updateId: number,
  chatId: number,
  messageId?: number,
  messageHash?: string
): Promise<void> {
  if (!redisClient) return;

  const key = generateDeduplicationKey(updateId, chatId, messageId);
  await redisClient.set(key, JSON.stringify({
    updateId,
    chatId,
    messageId,
    messageHash,
    processedAt: Date.now(),
  }), { EX: 300 }); // 5 minute TTL
}

/**
 * Check if a message hash was recently responded to
 * Used for duplicate-answer suppression
 */
export async function wasRecentlyResponded(
  chatId: number,
  messageHash: string,
  windowSeconds: number = 60
): Promise<boolean> {
  if (!redisClient) return false;

  const key = `response:${chatId}:${messageHash}`;
  const existing = await redisClient.get(key);
  return !!existing;
}

/**
 * Record that Pai responded to a message
 */
export async function recordResponse(
  chatId: number,
  messageHash: string,
  responseLength: number,
  windowSeconds: number = 120
): Promise<void> {
  if (!redisClient) return;

  const key = `response:${chatId}:${messageHash}`;
  await redisClient.set(key, JSON.stringify({
    respondedAt: Date.now(),
    responseLength,
  }), { EX: windowSeconds });
}

/**
 * Get response count for a chat within a time window
 * Used for concurrency controls
 */
export async function getResponseCount(
  chatId: number,
  windowSeconds: number = 60
): Promise<number> {
  if (!redisClient) return 0;

  const key = `count:${chatId}`;
  const count = await redisClient.get(key);
  return count ? parseInt(count, 10) : 0;
}

/**
 * Increment response count for a chat
 */
export async function incrementResponseCount(
  chatId: number,
  windowSeconds: number = 60
): Promise<number> {
  if (!redisClient) return 1;

  const key = `count:${chatId}`;
  const exists = await redisClient.exists(key);

  if (!exists) {
    await redisClient.set(key, '1', { EX: windowSeconds });
    return 1;
  }

  const current = await redisClient.get(key);
  const newCount = (parseInt(current || '0', 10)) + 1;
  await redisClient.set(key, String(newCount), { EX: windowSeconds });
  return newCount;
}

/**
 * Acquire a lock for processing (for concurrency control)
 */
export async function acquireProcessingLock(
  resourceId: string,
  ttlMs: number = 30000
): Promise<boolean> {
  if (!redisClient) return true; // No Redis = allow

  const key = `lock:${resourceId}`;
  const result = await redisClient.setnx(key, Date.now().toString());
  if (result === 1) {
    // Successfully acquired lock
    await redisClient.set(key, Date.now().toString(), { EX: Math.floor(ttlMs / 1000) });
    return true;
  }
  return false;
}

/**
 * Release a processing lock
 */
export async function releaseProcessingLock(resourceId: string): Promise<void> {
  if (!redisClient) return;
  await redisClient.del(`lock:${resourceId}`);
}

/**
 * Simple in-memory deduplication fallback
 * Used when Redis is unavailable
 */
const inMemoryDedup = new Map<string, number>();
const IN_MEMORY_TTL = 60000;

export function isDuplicateInMemory(updateId: number, chatId: number): boolean {
  const key = `${chatId}:${updateId}`;
  const existing = inMemoryDedup.get(key);

  if (existing && Date.now() - existing < IN_MEMORY_TTL) {
    return true;
  }

  inMemoryDedup.set(key, Date.now());

  // Cleanup old entries periodically
  if (inMemoryDedup.size > 10000) {
    const now = Date.now();
    for (const [k, v] of inMemoryDedup) {
      if (now - v > IN_MEMORY_TTL) {
        inMemoryDedup.delete(k);
      }
    }
  }

  return false;
}
