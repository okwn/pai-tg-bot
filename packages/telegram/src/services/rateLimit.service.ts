import { getRedisConnection } from '@pai/jobs';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

interface CooldownEntry {
  until: number;
}

/**
 * Rate limiting and cooldown service using Redis
 */
export class RateLimitService {
  private redis = getRedisConnection();

  private getRateLimitKey(chatId: number, userId: number): string {
    return `ratelimit:${chatId}:${userId}`;
  }

  private getCooldownKey(chatId: number, userId: number, command: string): string {
    return `cooldown:${chatId}:${userId}:${command}`;
  }

  private getSpamKey(chatId: number, userId: number): string {
    return `antispam:${chatId}:${userId}`;
  }

  /**
   * Check if user is rate limited in a chat
   * @returns true if rate limited, false if OK
   */
  async isRateLimited(chatId: number, userId: number, limit: number, windowSeconds: number): Promise<boolean> {
    const key = this.getRateLimitKey(chatId, userId);
    const now = Date.now();

    const current = await this.redis.get(key);

    if (!current) {
      // First request, set counter
      await this.redis.setex(key, windowSeconds, JSON.stringify({ count: 1, resetAt: now + windowSeconds * 1000 }));
      return false;
    }

    const entry: RateLimitEntry = JSON.parse(current);

    if (now > entry.resetAt) {
      // Window expired, reset
      await this.redis.setex(key, windowSeconds, JSON.stringify({ count: 1, resetAt: now + windowSeconds * 1000 }));
      return false;
    }

    if (entry.count >= limit) {
      return true;
    }

    // Increment counter
    entry.count++;
    const ttl = Math.ceil((entry.resetAt - now) / 1000);
    await this.redis.setex(key, ttl, JSON.stringify(entry));
    return false;
  }

  /**
   * Set cooldown for a command
   */
  async setCooldown(chatId: number, userId: number, command: string, seconds: number): Promise<void> {
    const key = this.getCooldownKey(chatId, userId, command);
    const until = Date.now() + seconds * 1000;
    await this.redis.setex(key, seconds, JSON.stringify({ until }));
  }

  /**
   * Check if command is on cooldown
   * @returns true if on cooldown, false if OK
   */
  async isOnCooldown(chatId: number, userId: number, command: string): Promise<boolean> {
    const key = this.getCooldownKey(chatId, userId, command);
    const current = await this.redis.get(key);

    if (!current) return false;

    const entry: CooldownEntry = JSON.parse(current);
    return Date.now() < entry.until;
  }

  /**
   * Get remaining cooldown time in seconds
   */
  async getCooldownRemaining(chatId: number, userId: number, command: string): Promise<number> {
    const key = this.getCooldownKey(chatId, userId, command);
    const current = await this.redis.get(key);

    if (!current) return 0;

    const entry: CooldownEntry = JSON.parse(current);
    const remaining = Math.ceil((entry.until - Date.now()) / 1000);
    return Math.max(0, remaining);
  }

  /**
   * Anti-spam: track message frequency
   * @returns true if spam detected
   */
  async isSpam(chatId: number, userId: number, threshold: number = 5, windowSeconds: number = 10): Promise<boolean> {
    const key = this.getSpamKey(chatId, userId);
    const now = Date.now();

    const current = await this.redis.get(key);

    if (!current) {
      await this.redis.setex(key, windowSeconds, '1');
      return false;
    }

    const count = parseInt(current, 10);

    if (count >= threshold) {
      return true;
    }

    await this.redis.incr(key);
    return false;
  }

  /**
   * Reset rate limit for a user (admin function)
   */
  async resetRateLimit(chatId: number, userId: number): Promise<void> {
    const key = this.getRateLimitKey(chatId, userId);
    await this.redis.del(key);
  }

  /**
   * Get current rate limit status for a user
   */
  async getRateLimitStatus(chatId: number, userId: number, limit: number): Promise<{ remaining: number; resetIn: number }> {
    const key = this.getRateLimitKey(chatId, userId);
    const current = await this.redis.get(key);

    if (!current) {
      return { remaining: limit, resetIn: 0 };
    }

    const entry: RateLimitEntry = JSON.parse(current);
    const resetIn = Math.max(0, Math.ceil((entry.resetAt - Date.now()) / 1000));
    return { remaining: Math.max(0, limit - entry.count), resetIn };
  }
}

export const rateLimitService = new RateLimitService();
