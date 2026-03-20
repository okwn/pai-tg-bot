import { getDb } from '@pai/db';
import { messages, groups } from '@pai/db';
import { eq, desc } from 'drizzle-orm';
import type { NewMessage, Message } from '@pai/db';

export class MessageService {
  /**
   * Store a new message
   */
  async createMessage(message: NewMessage): Promise<Message> {
    const db = getDb();
    const [created] = await db.insert(messages).values(message).returning();
    return created;
  }

  /**
   * Get recent messages for a group
   */
  async getGroupMessages(groupId: number, limit = 50): Promise<Message[]> {
    const db = getDb();
    return db
      .select()
      .from(messages)
      .where(eq(messages.groupId, groupId))
      .orderBy(desc(messages.createdAt))
      .limit(limit);
  }

  /**
   * Get message by ID
   */
  async getMessageById(id: number): Promise<Message | null> {
    const db = getDb();
    const [message] = await db.select().from(messages).where(eq(messages.id, id));
    return message || null;
  }
}
