/**
 * Hot-Path Cache Service
 * In-memory cache for frequently accessed data with TTL support
 * Used for chat settings, personas, and other frequently read data
 */

import type { PersonaConfig, ToneType } from './persona.service.js';
import { getCurrentPersona, getCurrentToneConfig } from './persona.service.js';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface ChatSettingsCache {
  autoReplyEnabled: boolean;
  latencyMode: string;
  provider: string;
  model: string;
}

/**
 * Simple in-memory cache with TTL
 */
export class HotPathCache {
  private cache: Map<string, CacheEntry<unknown>> = new Map();
  private accessOrder: string[] = [];
  private maxSize: number;

  constructor(maxSize: number = 1000) {
    this.maxSize = maxSize;
  }

  /**
   * Get a value from cache
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    // Check expiration
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      this.accessOrder = this.accessOrder.filter(k => k !== key);
      return null;
    }

    // Update access order (LRU)
    this.accessOrder = this.accessOrder.filter(k => k !== key);
    this.accessOrder.push(key);

    return entry.value as T;
  }

  /**
   * Set a value in cache with TTL
   */
  set<T>(key: string, value: T, ttlMs: number = 60000): void {
    // Evict oldest if at capacity
    if (this.cache.size >= this.maxSize && !this.cache.has(key)) {
      const oldest = this.accessOrder.shift();
      if (oldest) {
        this.cache.delete(oldest);
      }
    }

    this.cache.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });

    this.accessOrder = this.accessOrder.filter(k => k !== key);
    this.accessOrder.push(key);
  }

  /**
   * Delete a specific key
   */
  delete(key: string): void {
    this.cache.delete(key);
    this.accessOrder = this.accessOrder.filter(k => k !== key);
  }

  /**
   * Clear all cache
   */
  clear(): void {
    this.cache.clear();
    this.accessOrder = [];
  }

  /**
   * Get cache statistics
   */
  getStats(): { size: number; hits: number; misses: number } {
    return {
      size: this.cache.size,
      hits: this.accessOrder.length,
      misses: 0,
    };
  }
}

// Singleton instances
const chatSettingsCache = new HotPathCache(500);
const personaCache = new HotPathCache(100);
const recentContextCache = new HotPathCache(2000);

/**
 * Get cached chat settings
 */
export function getCachedChatSettings(chatId: string): ChatSettingsCache | null {
  const key = `chat:${chatId}`;
  return chatSettingsCache.get<ChatSettingsCache>(key);
}

/**
 * Cache chat settings
 */
export function setCachedChatSettings(chatId: string, settings: ChatSettingsCache, ttlMs: number = 30000): void {
  const key = `chat:${chatId}`;
  chatSettingsCache.set(key, settings, ttlMs);
}

/**
 * Invalidate chat settings cache
 */
export function invalidateChatSettingsCache(chatId: string): void {
  chatSettingsCache.delete(`chat:${chatId}`);
}

/**
 * Get cached persona
 */
export function getCachedPersona(personaName?: string): { persona: PersonaConfig; toneConfig: ReturnType<typeof getCurrentToneConfig> } | null {
  const key = personaName || 'current';
  return personaCache.get<{ persona: PersonaConfig; toneConfig: ReturnType<typeof getCurrentToneConfig> }>(key);
}

/**
 * Cache persona configuration
 */
export function setCachedPersona(
  personaName: string,
  data: { persona: PersonaConfig; toneConfig: ReturnType<typeof getCurrentToneConfig> },
  ttlMs: number = 60000
): void {
  personaCache.set(personaName, data, ttlMs);
}

/**
 * Recent context for a chat - used to avoid duplicate processing
 */
export interface RecentContextEntry {
  messageHash: string;
  timestamp: number;
  userId: number;
  responseContent?: string;
}

/**
 * Get recent context entries for a chat
 */
export function getRecentContext(chatId: string): RecentContextEntry[] {
  const key = `context:${chatId}`;
  return recentContextCache.get<RecentContextEntry[]>(key) || [];
}

/**
 * Add a recent context entry
 */
export function addRecentContext(chatId: string, entry: RecentContextEntry, ttlMs: number = 120000): void {
  const key = `context:${chatId}`;
  const existing = getRecentContext(chatId);
  existing.unshift(entry);
  // Keep only last 20 entries
  const trimmed = existing.slice(0, 20);
  recentContextCache.set(key, trimmed, ttlMs);
}

/**
 * Check if message was recently processed
 */
export function wasRecentlyProcessed(chatId: string, messageHash: string, windowMs: number = 30000): boolean {
  const recent = getRecentContext(chatId);
  const cutoff = Date.now() - windowMs;
  return recent.some(e => e.messageHash === messageHash && e.timestamp > cutoff);
}

/**
 * Clear recent context for a chat
 */
export function clearRecentContext(chatId: string): void {
  recentContextCache.delete(`context:${chatId}`);
}

/**
 * Get all cache statistics
 */
export function getAllCacheStats(): Record<string, { size: number }> {
  return {
    chatSettings: { size: chatSettingsCache.getStats().size },
    persona: { size: personaCache.getStats().size },
    recentContext: { size: recentContextCache.getStats().size },
  };
}
