import { getDb } from '@pai/db';
import { memories, groups, type Memory, type NewMemory, type MemoryScope } from '@pai/db';
import { eq, desc, asc, and, sql, inArray } from 'drizzle-orm';

export interface MemoryFilter {
  scope?: MemoryScope;
  groupId?: number;
  telegramUserId?: string;
  embeddingStatus?: 'pending' | 'processing' | 'completed' | 'failed';
  source?: string;
  limit?: number;
  offset?: number;
}

export class MemoryRepository {
  /**
   * Create a new memory
   */
  async create(memory: NewMemory): Promise<Memory> {
    const db = getDb();
    const [created] = await db.insert(memories).values(memory).returning();
    return created;
  }

  /**
   * Create multiple memories
   */
  async createMany(memoryItems: NewMemory[]): Promise<Memory[]> {
    const db = getDb();
    const created = await db.insert(memories).values(memoryItems).returning();
    return created;
  }

  /**
   * Get memory by ID
   */
  async getById(id: number): Promise<Memory | null> {
    const db = getDb();
    const [memory] = await db.select().from(memories).where(eq(memories.id, id));
    return memory || null;
  }

  /**
   * Find memories by IDs
   */
  async getByIds(ids: number[]): Promise<Memory[]> {
    const db = getDb();
    return db.select().from(memories).where(inArray(memories.id, ids));
  }

  /**
   * List memories with filters
   */
  async list(filter: MemoryFilter): Promise<Memory[]> {
    const db = getDb();
    const conditions = [];

    if (filter.scope) {
      conditions.push(eq(memories.scope, filter.scope));
    }
    if (filter.groupId !== undefined) {
      if (filter.scope === 'global') {
        conditions.push(sql`${memories.groupId} IS NULL`);
      } else {
        conditions.push(eq(memories.groupId, filter.groupId));
      }
    }
    if (filter.telegramUserId) {
      conditions.push(eq(memories.telegramUserId, filter.telegramUserId));
    }
    if (filter.embeddingStatus) {
      conditions.push(eq(memories.embeddingStatus, filter.embeddingStatus));
    }
    if (filter.source) {
      conditions.push(eq(memories.source, filter.source));
    }

    const query = db
      .select()
      .from(memories)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(memories.createdAt))
      .limit(filter.limit || 50)
      .offset(filter.offset || 0);

    return query;
  }

  /**
   * Get recent memories for a chat
   */
  async getRecentByChat(groupId: number, limit = 20): Promise<Memory[]> {
    const db = getDb();
    return db
      .select()
      .from(memories)
      .where(
        and(
          eq(memories.groupId, groupId),
          eq(memories.scope, 'chat' as MemoryScope)
        )
      )
      .orderBy(desc(memories.createdAt))
      .limit(limit);
  }

  /**
   * Get global memories
   */
  async getGlobal(limit = 50): Promise<Memory[]> {
    const db = getDb();
    return db
      .select()
      .from(memories)
      .where(and(eq(memories.scope, 'global' as MemoryScope)))
      .orderBy(desc(memories.createdAt))
      .limit(limit);
  }

  /**
   * Get user memories
   */
  async getByUser(telegramUserId: string, groupId?: number, limit = 20): Promise<Memory[]> {
    const db = getDb();
    const conditions = [
      eq(memories.telegramUserId, telegramUserId),
      eq(memories.scope, 'user' as MemoryScope),
    ];
    if (groupId) {
      conditions.push(eq(memories.groupId, groupId));
    }

    return db
      .select()
      .from(memories)
      .where(and(...conditions))
      .orderBy(desc(memories.createdAt))
      .limit(limit);
  }

  /**
   * Update memory
   */
  async update(id: number, updates: Partial<Memory>): Promise<Memory | null> {
    const db = getDb();
    const [updated] = await db
      .update(memories)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(memories.id, id))
      .returning();
    return updated || null;
  }

  /**
   * Update embedding
   */
  async updateEmbedding(id: number, embedding: number[], jobId?: string): Promise<void> {
    const db = getDb();
    await db
      .update(memories)
      .set({
        embedding,
        embeddingStatus: 'completed',
        embeddingJobId: jobId,
        updatedAt: new Date(),
      })
      .where(eq(memories.id, id));
  }

  /**
   * Update embedding status
   */
  async updateEmbeddingStatus(id: number, status: 'pending' | 'processing' | 'completed' | 'failed', error?: string): Promise<void> {
    const db = getDb();
    await db
      .update(memories)
      .set({
        embeddingStatus: status,
        updatedAt: new Date(),
      })
      .where(eq(memories.id, id));
  }

  /**
   * Delete memory
   */
  async delete(id: number): Promise<boolean> {
    const db = getDb();
    const result = await db.delete(memories).where(eq(memories.id, id));
    return result.rowCount > 0;
  }

  /**
   * Delete memories by IDs
   */
  async deleteMany(ids: number[]): Promise<number> {
    const db = getDb();
    const result = await db.delete(memories).where(inArray(memories.id, ids));
    return result.rowCount || 0;
  }

  /**
   * Get memories pending embedding
   */
  async getPendingEmbeddings(limit = 100): Promise<Memory[]> {
    const db = getDb();
    return db
      .select()
      .from(memories)
      .where(eq(memories.embeddingStatus, 'pending' as const))
      .limit(limit);
  }

  /**
   * Semantic search using vector similarity
   */
  async semanticSearch(groupId: number | null, queryEmbedding: number[], limit = 10): Promise<Memory[]> {
    const db = getDb();

    // Use pgvector's <=> operator for cosine distance
    const results = await db.execute(
      sql`
        SELECT *,
               1 - (embedding <=> ${queryEmbedding}::vector) as similarity
        FROM memories
        WHERE embedding_status = 'completed'
          AND ($1::integer IS NULL OR group_id = $1)
        ORDER BY embedding <=> ${queryEmbedding}::vector
        LIMIT ${limit}
      `,
      [groupId]
    );

    return results.rows as Memory[];
  }

  /**
   * Hybrid search: keyword + semantic
   */
  async hybridSearch(
    groupId: number | null,
    queryEmbedding: number[],
    keywordQuery: string,
    limit = 10
  ): Promise<Memory[]> {
    const db = getDb();
    const normalizedKeyword = keywordQuery.toLowerCase().trim();

    const results = await db.execute(
      sql`
        SELECT *,
               1 - (embedding <=> ${queryEmbedding}::vector) as similarity
        FROM memories
        WHERE embedding_status = 'completed'
          AND ($1::integer IS NULL OR group_id = $1)
          AND (normalized_content LIKE ${'%' + normalizedKeyword + '%'} OR similarity > 0.7)
        ORDER BY similarity DESC
        LIMIT ${limit}
      `,
      [groupId]
    );

    return results.rows as Memory[];
  }

  /**
   * Count memories
   */
  async count(filter?: MemoryFilter): Promise<number> {
    const db = getDb();
    const conditions = [];

    if (filter?.scope) conditions.push(eq(memories.scope, filter.scope));
    if (filter?.groupId !== undefined) conditions.push(eq(memories.groupId, filter.groupId));
    if (filter?.telegramUserId) conditions.push(eq(memories.telegramUserId, filter.telegramUserId));

    const result = await db
      .select({ count: sql<number>`count(*)` })
      .from(memories)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    return Number(result[0]?.count) || 0;
  }
}

export const memoryRepository = new MemoryRepository();
