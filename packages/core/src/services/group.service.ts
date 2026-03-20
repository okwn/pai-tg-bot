import { getDb } from '@pai/db';
import { groups } from '@pai/db';
import { eq } from 'drizzle-orm';
import type { NewGroup, Group } from '@pai/db';

export class GroupService {
  /**
   * Get or create a group by Telegram chat ID
   */
  async getOrCreateGroup(telegramChatId: string, title?: string): Promise<Group> {
    const db = getDb();

    // Try to find existing group
    const [existing] = await db
      .select()
      .from(groups)
      .where(eq(groups.telegramChatId, telegramChatId));

    if (existing) {
      // Update title if changed
      if (title && title !== existing.title) {
        await db
          .update(groups)
          .set({ title, updatedAt: new Date() })
          .where(eq(groups.id, existing.id));
        return { ...existing, title };
      }
      return existing;
    }

    // Create new group
    const [created] = await db
      .insert(groups)
      .values({
        telegramChatId,
        title,
        settings: JSON.stringify({}),
      })
      .returning();

    return created;
  }

  /**
   * Get group by ID
   */
  async getGroupById(id: number): Promise<Group | null> {
    const db = getDb();
    const [group] = await db.select().from(groups).where(eq(groups.id, id));
    return group || null;
  }

  /**
   * Get group by Telegram chat ID
   */
  async getGroupByChatId(telegramChatId: string): Promise<Group | null> {
    const db = getDb();
    const [group] = await db
      .select()
      .from(groups)
      .where(eq(groups.telegramChatId, telegramChatId));
    return group || null;
  }

  /**
   * Update group settings
   */
  async updateGroupSettings(id: number, settings: Record<string, unknown>): Promise<void> {
    const db = getDb();
    await db
      .update(groups)
      .set({
        settings: JSON.stringify(settings),
        updatedAt: new Date(),
      })
      .where(eq(groups.id, id));
  }
}
