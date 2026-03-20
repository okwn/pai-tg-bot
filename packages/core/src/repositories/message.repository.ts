import { getDb } from '@pai/db';
import { messages, type Message, type NewMessage } from '@pai/db';
import { eq, desc, and, sql, gte, inArray } from 'drizzle-orm';

export interface MessageFilter {
  groupId?: number;
  telegramChatId?: string;
  telegramUserId?: string;
  role?: 'user' | 'assistant' | 'system';
  fromDate?: Date;
  toDate?: Date;
  limit?: number;
  offset?: number;
}

export class MessageRepository {
  /**
   * Create a new message
   */
  async create(message: NewMessage): Promise<Message> {
    const db = getDb();
    const [created] = await db.insert(messages).values(message).returning();
    return created;
  }

  /**
   * Create multiple messages
   */
  async createMany(messageItems: NewMessage[]): Promise<Message[]> {
    const db = getDb();
    const created = await db.insert(messages).values(messageItems).returning();
    return created;
  }

  /**
   * Get message by ID
   */
  async getById(id: number): Promise<Message | null> {
    const db = getDb();
    const [message] = await db.select().from(messages).where(eq(messages.id, id));
    return message || null;
  }

  /**
   * Find messages by IDs
   */
  async getByIds(ids: number[]): Promise<Message[]> {
    const db = getDb();
    return db.select().from(messages).where(inArray(messages.id, ids));
  }

  /**
   * List messages with filters
   */
  async list(filter: MessageFilter): Promise<Message[]> {
    const db = getDb();
    const conditions = [];

    if (filter.groupId) {
      conditions.push(eq(messages.groupId, filter.groupId));
    }
    if (filter.telegramChatId) {
      conditions.push(eq(messages.telegramChatId, filter.telegramChatId));
    }
    if (filter.telegramUserId) {
      conditions.push(eq(messages.telegramUserId, filter.telegramUserId));
    }
    if (filter.role) {
      conditions.push(eq(messages.role, filter.role));
    }
    if (filter.fromDate) {
      conditions.push(gte(messages.createdAt, filter.fromDate));
    }

    return db
      .select()
      .from(messages)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(messages.createdAt))
      .limit(filter.limit || 100)
      .offset(filter.offset || 0);
  }

  /**
   * Get recent messages for a chat
   */
  async getRecent(telegramChatId: string, limit = 50): Promise<Message[]> {
    const db = getDb();
    return db
      .select()
      .from(messages)
      .where(eq(messages.telegramChatId, telegramChatId))
      .orderBy(desc(messages.createdAt))
      .limit(limit);
  }

  /**
   * Get recent messages by group ID
   */
  async getRecentByGroup(groupId: number, limit = 50): Promise<Message[]> {
    const db = getDb();
    return db
      .select()
      .from(messages)
      .where(eq(messages.groupId, groupId))
      .orderBy(desc(messages.createdAt))
      .limit(limit);
  }

  /**
   * Get last N messages (chronological order)
   */
  async getLastN(telegramChatId: string, n: number): Promise<Message[]> {
    const db = getDb();
    const results = await db
      .select()
      .from(messages)
      .where(eq(messages.telegramChatId, telegramChatId))
      .orderBy(desc(messages.createdAt))
      .limit(n);

    // Reverse to get chronological order
    return results.reverse();
  }

  /**
   * Get messages in a time range
   */
  async getInTimeRange(telegramChatId: string, from: Date, to: Date): Promise<Message[]> {
    const db = getDb();
    return db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.telegramChatId, telegramChatId),
          gte(messages.createdAt, from),
          sql`${messages.createdAt} <= ${to}`
        )
      )
      .orderBy(messages.createdAt);
  }

  /**
   * Get conversation context (messages around a specific message)
   */
  async getContext(messageId: number, before = 5, after = 5): Promise<Message[]> {
    const db = getDb();

    // Get the reference message
    const [refMessage] = await db.select().from(messages).where(eq(messages.id, messageId));
    if (!refMessage) return [];

    const beforeMessages = await db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.telegramChatId, refMessage.telegramChatId),
          sql`${messages.createdAt} < ${refMessage.createdAt}`
        )
      )
      .orderBy(desc(messages.createdAt))
      .limit(before);

    const afterMessages = await db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.telegramChatId, refMessage.telegramChatId),
          sql`${messages.createdAt} > ${refMessage.createdAt}`
        )
      )
      .orderBy(messages.createdAt)
      .limit(after);

    // Combine and sort
    return [...beforeMessages.reverse(), refMessage, ...afterMessages];
  }

  /**
   * Search messages by content
   */
  async search(telegramChatId: string, query: string, limit = 20): Promise<Message[]> {
    const db = getDb();
    const pattern = `%${query.toLowerCase()}%`;

    return db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.telegramChatId, telegramChatId),
          sql`LOWER(${messages.normalizedContent || messages.content}) LIKE ${pattern}`
        )
      )
      .orderBy(desc(messages.createdAt))
      .limit(limit);
  }

  /**
   * Update message
   */
  async update(id: number, updates: Partial<Message>): Promise<Message | null> {
    const db = getDb();
    const [updated] = await db
      .update(messages)
      .set(updates)
      .where(eq(messages.id, id))
      .returning();
    return updated || null;
  }

  /**
   * Delete message
   */
  async delete(id: number): Promise<boolean> {
    const db = getDb();
    const result = await db.delete(messages).where(eq(messages.id, id));
    return result.rowCount > 0;
  }

  /**
   * Delete messages by IDs
   */
  async deleteMany(ids: number[]): Promise<number> {
    const db = getDb();
    const result = await db.delete(messages).where(inArray(messages.id, ids));
    return result.rowCount || 0;
  }

  /**
   * Count messages
   */
  async count(filter?: Partial<MessageFilter>): Promise<number> {
    const db = getDb();
    const conditions = [];

    if (filter?.telegramChatId) conditions.push(eq(messages.telegramChatId, filter.telegramChatId));
    if (filter?.groupId) conditions.push(eq(messages.groupId, filter.groupId));
    if (filter?.telegramUserId) conditions.push(eq(messages.telegramUserId, filter.telegramUserId));

    const result = await db
      .select({ count: sql<number>`count(*)` })
      .from(messages)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    return Number(result[0]?.count) || 0;
  }

  /**
   * Normalize text for search
   */
  normalizeText(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, '') // Remove punctuation
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();
  }
}

export const messageRepository = new MessageRepository();
