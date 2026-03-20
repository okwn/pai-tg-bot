/**
 * Reply Policy Engine
 * Decides WHEN Pai should respond to messages
 */

import type { Context } from 'grammy';

export interface ReplyContext {
  isMentioned: boolean;
  isReplyToBot: boolean;
  isCommand: boolean;
  isGroup: boolean;
  isDM: boolean;
  isAdmin: boolean;
  messageText?: string;
  chatId: number;
  userId: number;
}

export interface ReplyPolicyResult {
  shouldRespond: boolean;
  confidence: number; // 0-100
  reason: string;
  priority: 'high' | 'medium' | 'low' | 'none';
  responseType: 'direct' | 'casual' | 'no-response' | 'deferred';
}

export interface RecentReplyTracker {
  chatId: number;
  userId: number;
  lastRepliedAt: Date;
  lastMessageHash: string;
  recentTopics: string[];
}

/**
 * Questions that indicate Pai should NOT answer
 * These are better suited for humans or other sources
 */
const LOW_VALUE_QUESTIONS = [
  'what is your favorite',
  'do you think about',
  'if you could',
  'who would win',
  'what do you think of me',
];

const SENSITIVE_TOPICS = [
  'politics',
  'religion',
  'relationships advice',
  'medical advice',
  'financial advice',
];

/**
 * Phrases that suggest Pai should engage
 */
const ENGAGEMENT_TRIGGERS = [
  'pai',
  'hey pai',
  '@pai',
  'everyone',
  'guys',
  'folks',
  'team',
];

const DIRECT_ADDRESS_TRIGGERS = [
  'can you',
  'could you',
  'would you',
  'please',
  'help',
  'tell me',
  'what is',
  'how do',
  'why does',
  'thanks',
  'thank you',
];

class ReplyPolicyEngine {
  private recentReplies: Map<string, RecentReplyTracker> = new Map();
  private recentMessages: Map<string, string[]> = new Map(); // chatId -> recent message hashes

  /**
   * Generate a unique key for tracking
   */
  private getTrackingKey(chatId: number, userId: number): string {
    return `${chatId}:${userId}`;
  }

  /**
   * Calculate message hash for duplicate detection
   */
  private hashMessage(text: string): string {
    return text.toLowerCase().replace(/[^\w\s]/g, '').trim().slice(0, 50);
  }

  /**
   * Check if this is a low-value question that doesn't need answering
   */
  private isLowValueQuestion(text: string): boolean {
    const lower = text.toLowerCase();
    return LOW_VALUE_QUESTIONS.some(q => lower.includes(q));
  }

  /**
   * Check if this is a sensitive topic
   */
  private isSensitiveTopic(text: string): boolean {
    const lower = text.toLowerCase();
    return SENSITIVE_TOPICS.some(t => lower.includes(t));
  }

  /**
   * Check if this is direct engagement with Pai
   */
  private isDirectEngagement(ctx: ReplyContext): boolean {
    if (ctx.isMentioned || ctx.isReplyToBot) return true;
    if (ctx.isCommand) return true;
    if (ctx.messageText) {
      const lower = ctx.messageText.toLowerCase();
      return DIRECT_ADDRESS_TRIGGERS.some(t => lower.includes(t));
    }
    return false;
  }

  /**
   * Check for engagement triggers in group chat
   */
  private hasEngagementTrigger(text?: string): boolean {
    if (!text) return false;
    const lower = text.toLowerCase();
    return ENGAGEMENT_TRIGGERS.some(t => lower.includes(t));
  }

  /**
   * Check if user recently asked the same thing
   */
  private hasDuplicateRecentTopic(chatId: number, messageHash: string): boolean {
    const key = String(chatId);
    const recent = this.recentMessages.get(key) || [];
    return recent.includes(messageHash);
  }

  /**
   * Update recent message tracking
   */
  private trackMessage(chatId: number, messageHash: string): void {
    const key = String(chatId);
    const recent = this.recentMessages.get(key) || [];
    recent.unshift(messageHash);
    // Keep only last 5 unique messages
    this.recentMessages.set(key, [...new Set(recent)].slice(0, 5));
  }

  /**
   * Calculate time since last reply
   */
  private timeSinceLastReply(chatId: number): number {
    const tracker = this.recentReplies.get(String(chatId));
    if (!tracker) return Infinity;
    return Date.now() - tracker.lastRepliedAt.getTime();
  }

  /**
   * Evaluate the reply policy
   */
  evaluate(ctx: ReplyContext): ReplyPolicyResult {
    const {
      isMentioned,
      isReplyToBot,
      isCommand,
      isGroup,
      isDM,
      messageText,
      chatId,
    } = ctx;

    // DM conversations - be more responsive
    if (isDM) {
      if (isCommand) {
        return {
          shouldRespond: false, // Commands handled separately
          confidence: 100,
          reason: 'Command - handled by command handler',
          priority: 'none',
          responseType: 'direct',
        };
      }

      return {
        shouldRespond: true,
        confidence: 90,
        reason: 'Direct DM - engage naturally',
        priority: 'high',
        responseType: 'direct',
      };
    }

    // Group chat logic
    if (isGroup) {
      // Direct mention or reply - high priority
      if (isMentioned || isReplyToBot) {
        // Check for sensitive topics
        if (messageText && this.isSensitiveTopic(messageText)) {
          return {
            shouldRespond: true,
            confidence: 40,
            reason: 'Sensitive topic - be careful and concise',
            priority: 'medium',
            responseType: 'casual',
          };
        }

        return {
          shouldRespond: true,
          confidence: 95,
          reason: 'Direct mention or reply in group',
          priority: 'high',
          responseType: 'direct',
        };
      }

      // Command - handled separately but acknowledge
      if (isCommand) {
        return {
          shouldRespond: false,
          confidence: 100,
          reason: 'Command - handled by command handler',
          priority: 'none',
          responseType: 'direct',
        };
      }

      // "Do not over-answer" logic for group chats
      const timeSince = this.timeSinceLastReply(chatId);
      const messageHash = messageText ? this.hashMessage(messageText) : '';

      // Check for duplicate topic
      if (messageText && this.hasDuplicateRecentTopic(chatId, messageHash)) {
        return {
          shouldRespond: false,
          confidence: 80,
          reason: 'Duplicate topic - avoid repeating',
          priority: 'none',
          responseType: 'no-response',
        };
      }

      // Track this message
      if (messageText) {
        this.trackMessage(chatId, messageHash);
      }

      // Low value question
      if (messageText && this.isLowValueQuestion(messageText)) {
        return {
          shouldRespond: false,
          confidence: 70,
          reason: 'Low-value question - let humans answer',
          priority: 'none',
          responseType: 'no-response',
        };
      }

      // Engagement triggers like "everyone", "guys"
      if (this.hasEngagementTrigger(messageText)) {
        // Only if recently active (within 2 minutes)
        if (timeSince < 2 * 60 * 1000) {
          return {
            shouldRespond: true,
            confidence: 60,
            reason: 'Group engagement trigger - light response ok',
            priority: 'medium',
            responseType: 'casual',
          };
        }
      }

      // General group message - only if quiet for a while
      if (timeSince > 5 * 60 * 1000) {
        // 5 minutes of silence
        if (messageText && this.isDirectEngagement(ctx)) {
          return {
            shouldRespond: true,
            confidence: 50,
            reason: 'Direct address after silence - engage',
            priority: 'medium',
            responseType: 'casual',
          };
        }
      }

      // Default: don't respond to general chat noise
      return {
        shouldRespond: false,
        confidence: 60,
        reason: 'General group chat - avoid noise',
        priority: 'none',
        responseType: 'no-response',
      };
    }

    // Fallback - shouldn't happen but be safe
    return {
      shouldRespond: false,
      confidence: 50,
      reason: 'Unknown context',
      priority: 'none',
      responseType: 'no-response',
    };
  }

  /**
   * Record that Pai replied to someone
   */
  recordReply(chatId: number, userId: number, topic?: string): void {
    const key = this.getTrackingKey(chatId, userId);
    this.recentReplies.set(key, {
      chatId,
      userId,
      lastRepliedAt: new Date(),
      lastMessageHash: '',
      recentTopics: topic ? [...new Set([topic])].slice(0, 3) : [],
    });
  }

  /**
   * Get reply statistics for a chat
   */
  getReplyStats(chatId: number): {
    lastReplyAt?: Date;
    activeUsers: number;
  } {
    let activeUsers = 0;
    let lastReplyAt: Date | undefined;

    for (const [key, tracker] of this.recentReplies) {
      if (tracker.chatId === chatId) {
        activeUsers++;
        if (!lastReplyAt || tracker.lastRepliedAt > lastReplyAt) {
          lastReplyAt = tracker.lastRepliedAt;
        }
      }
    }

    return { lastReplyAt, activeUsers };
  }
}

// Singleton instance
let policyEngine: ReplyPolicyEngine | null = null;

export function getReplyPolicyEngine(): ReplyPolicyEngine {
  if (!policyEngine) {
    policyEngine = new ReplyPolicyEngine();
  }
  return policyEngine;
}

// Re-export types
export type { ToneType, PersonaName, ToneConfig, PersonaConfig } from './persona.service.js';
