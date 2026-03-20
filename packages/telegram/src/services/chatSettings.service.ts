import { getDb } from '@pai/db';
import { groups } from '@pai/db';
import { eq } from 'drizzle-orm';

export interface ChatSettings {
  autoReply: boolean;
  mentionsOnly: boolean;
  rateLimit: number; // messages per minute
  cooldownSeconds: number;
  antiSpamEnabled: boolean;
  admins: string[]; // Telegram user IDs
}

const DEFAULT_SETTINGS: ChatSettings = {
  autoReply: false,
  mentionsOnly: true,
  rateLimit: 10,
  cooldownSeconds: 5,
  antiSpamEnabled: true,
  admins: [],
};

export class ChatSettingsService {
  /**
   * Get settings for a chat, creating default if not exists
   */
  async getSettings(telegramChatId: string): Promise<ChatSettings> {
    const db = getDb();

    const [group] = await db
      .select()
      .from(groups)
      .where(eq(groups.telegramChatId, telegramChatId));

    if (!group) {
      return DEFAULT_SETTINGS;
    }

    try {
      const settings = JSON.parse(group.settings || '{}');
      return {
        ...DEFAULT_SETTINGS,
        ...settings,
      };
    } catch {
      return DEFAULT_SETTINGS;
    }
  }

  /**
   * Update settings for a chat
   */
  async updateSettings(telegramChatId: string, settings: Partial<ChatSettings>): Promise<void> {
    const db = getDb();

    // Get existing group or create
    let [group] = await db
      .select()
      .from(groups)
      .where(eq(groups.telegramChatId, telegramChatId));

    if (!group) {
      // Create group with settings
      const currentSettings = { ...DEFAULT_SETTINGS, ...settings };
      await db.insert(groups).values({
        telegramChatId,
        settings: JSON.stringify(currentSettings),
      });
      return;
    }

    // Merge settings
    const currentSettings = JSON.parse(group.settings || '{}');
    const newSettings = { ...currentSettings, ...settings };

    await db
      .update(groups)
      .set({
        settings: JSON.stringify(newSettings),
        updatedAt: new Date(),
      })
      .where(eq(groups.id, group.id));
  }

  /**
   * Enable/disable auto-reply for a chat
   */
  async setAutoReply(telegramChatId: string, enabled: boolean): Promise<void> {
    await this.updateSettings(telegramChatId, { autoReply: enabled });
  }

  /**
   * Add an admin to a chat
   */
  async addAdmin(telegramChatId: string, userId: string): Promise<void> {
    const settings = await this.getSettings(telegramChatId);
    if (!settings.admins.includes(userId)) {
      settings.admins.push(userId);
      await this.updateSettings(telegramChatId, { admins: settings.admins });
    }
  }

  /**
   * Remove an admin from a chat
   */
  async removeAdmin(telegramChatId: string, userId: string): Promise<void> {
    const settings = await this.getSettings(telegramChatId);
    settings.admins = settings.admins.filter(id => id !== userId);
    await this.updateSettings(telegramChatId, { admins: settings.admins });
  }

  /**
   * Check if user is an admin of the chat
   */
  async isAdmin(telegramChatId: string, userId: string): Promise<boolean> {
    const settings = await this.getSettings(telegramChatId);
    return settings.admins.includes(userId);
  }

  /**
   * Set bot admins (global admin list stored in config or env)
   */
  isGlobalAdmin(userId: string): boolean {
    const globalAdmins = process.env.BOT_ADMIN_IDS?.split(',') || [];
    return globalAdmins.includes(userId);
  }
}

export const chatSettingsService = new ChatSettingsService();
