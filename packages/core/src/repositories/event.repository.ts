import { getDb } from '@pai/db';
import { events, type Event, type NewEvent, type EventType } from '@pai/db';
import { eq, desc, and, sql, gte, lte, inArray } from 'drizzle-orm';

export interface EventFilter {
  groupId: number;
  eventType?: EventType;
  resolved?: boolean;
  fromDate?: Date;
  toDate?: Date;
  limit?: number;
  offset?: number;
}

export interface EventSearchQuery {
  groupId: number;
  query?: string;
  eventType?: EventType;
  resolved?: boolean;
  fromDate?: Date;
  toDate?: Date;
  limit?: number;
  offset?: number;
}

export class EventRepository {
  /**
   * Create a new event
   */
  async create(event: NewEvent): Promise<Event> {
    const db = getDb();
    const [created] = await db.insert(events).values(event).returning();
    return created;
  }

  /**
   * Create multiple events
   */
  async createMany(eventItems: NewEvent[]): Promise<Event[]> {
    const db = getDb();
    const created = await db.insert(events).values(eventItems).returning();
    return created;
  }

  /**
   * Get event by ID
   */
  async getById(id: number): Promise<Event | null> {
    const db = getDb();
    const [event] = await db.select().from(events).where(eq(events.id, id));
    return event || null;
  }

  /**
   * Find events by IDs
   */
  async getByIds(ids: number[]): Promise<Event[]> {
    const db = getDb();
    return db.select().from(events).where(inArray(events.id, ids));
  }

  /**
   * List events with filters
   */
  async list(filter: EventFilter): Promise<Event[]> {
    const db = getDb();
    const conditions = [eq(events.groupId, filter.groupId)];

    if (filter.eventType) {
      conditions.push(eq(events.eventType, filter.eventType));
    }
    if (filter.resolved !== undefined) {
      conditions.push(eq(events.resolved, filter.resolved));
    }
    if (filter.fromDate) {
      conditions.push(gte(events.eventDate, filter.fromDate));
    }
    if (filter.toDate) {
      conditions.push(lte(events.eventDate, filter.toDate));
    }

    return db
      .select()
      .from(events)
      .where(and(...conditions))
      .orderBy(desc(events.createdAt))
      .limit(filter.limit || 50)
      .offset(filter.offset || 0);
  }

  /**
   * Get recent events for a chat
   */
  async getRecent(groupId: number, limit = 10): Promise<Event[]> {
    const db = getDb();
    return db
      .select()
      .from(events)
      .where(eq(events.groupId, groupId))
      .orderBy(desc(events.createdAt))
      .limit(limit);
  }

  /**
   * Get last N events
   */
  async getLastN(groupId: number, n: number): Promise<Event[]> {
    const db = getDb();
    return db
      .select()
      .from(events)
      .where(eq(events.groupId, groupId))
      .orderBy(desc(events.createdAt))
      .limit(n);
  }

  /**
   * Get upcoming events (future event dates)
   */
  async getUpcoming(groupId: number, limit = 10): Promise<Event[]> {
    const db = getDb();
    return db
      .select()
      .from(events)
      .where(
        and(
          eq(events.groupId, groupId),
          sql`${events.eventDate} > NOW()`,
          eq(events.resolved, false)
        )
      )
      .orderBy(events.eventDate)
      .limit(limit);
  }

  /**
   * Get events by type
   */
  async getByType(groupId: number, eventType: EventType, limit = 50): Promise<Event[]> {
    const db = getDb();
    return db
      .select()
      .from(events)
      .where(
        and(
          eq(events.groupId, groupId),
          eq(events.eventType, eventType)
        )
      )
      .orderBy(desc(events.createdAt))
      .limit(limit);
  }

  /**
   * Get unresolved events
   */
  async getUnresolved(groupId: number, limit = 50): Promise<Event[]> {
    const db = getDb();
    return db
      .select()
      .from(events)
      .where(
        and(
          eq(events.groupId, groupId),
          eq(events.resolved, false)
        )
      )
      .orderBy(desc(events.createdAt))
      .limit(limit);
  }

  /**
   * Update event
   */
  async update(id: number, updates: Partial<Event>): Promise<Event | null> {
    const db = getDb();
    const [updated] = await db
      .update(events)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(events.id, id))
      .returning();
    return updated || null;
  }

  /**
   * Mark event as resolved
   */
  async resolve(id: number, resolvedBy: string): Promise<Event | null> {
    return this.update(id, {
      resolved: true,
      resolvedAt: new Date(),
      resolvedBy,
    });
  }

  /**
   * Unresolve event
   */
  async unresolve(id: number): Promise<Event | null> {
    return this.update(id, {
      resolved: false,
      resolvedAt: null,
      resolvedBy: null,
    });
  }

  /**
   * Update embedding
   */
  async updateEmbedding(id: number, embedding: number[], jobId?: string): Promise<void> {
    const db = getDb();
    await db
      .update(events)
      .set({
        embedding,
        embeddingStatus: 'completed',
        embeddingJobId: jobId,
        updatedAt: new Date(),
      })
      .where(eq(events.id, id));
  }

  /**
   * Delete event
   */
  async delete(id: number): Promise<boolean> {
    const db = getDb();
    const result = await db.delete(events).where(eq(events.id, id));
    return result.rowCount > 0;
  }

  /**
   * Delete events by IDs
   */
  async deleteMany(ids: number[]): Promise<number> {
    const db = getDb();
    const result = await db.delete(events).where(inArray(events.id, ids));
    return result.rowCount || 0;
  }

  /**
   * Semantic search using vector similarity
   */
  async semanticSearch(groupId: number, queryEmbedding: number[], limit = 10): Promise<Event[]> {
    const db = getDb();

    const results = await db.execute(
      sql`
        SELECT *,
               1 - (embedding <=> ${queryEmbedding}::vector) as similarity
        FROM events
        WHERE group_id = ${groupId}
          AND embedding_status = 'completed'
        ORDER BY embedding <=> ${queryEmbedding}::vector
        LIMIT ${limit}
      `,
    );

    return results.rows as Event[];
  }

  /**
   * Keyword search
   */
  async keywordSearch(query: EventSearchQuery): Promise<Event[]> {
    const db = getDb();
    const conditions = [eq(events.groupId, query.groupId)];

    if (query.eventType) {
      conditions.push(eq(events.eventType, query.eventType));
    }
    if (query.resolved !== undefined) {
      conditions.push(eq(events.resolved, query.resolved));
    }
    if (query.fromDate) {
      conditions.push(gte(events.eventDate, query.fromDate));
    }
    if (query.toDate) {
      conditions.push(lte(events.eventDate, query.toDate));
    }

    // Keyword search on title and description
    const keywordPattern = `%${query.query?.toLowerCase() || ''}%`;
    conditions.push(
      sql`(
        LOWER(${events.normalizedTitle}) LIKE ${keywordPattern}
        OR LOWER(${events.normalizedDescription}) LIKE ${keywordPattern}
      )`
    );

    return db
      .select()
      .from(events)
      .where(and(...conditions))
      .orderBy(desc(events.createdAt))
      .limit(query.limit || 20);
  }

  /**
   * Hybrid search: keyword + semantic + filters
   */
  async hybridSearch(query: EventSearchQuery, queryEmbedding?: number[]): Promise<Event[]> {
    if (!queryEmbedding || !query.query) {
      return this.keywordSearch(query);
    }

    const db = getDb();
    const conditions = [eq(events.groupId, query.groupId)];

    if (query.eventType) {
      conditions.push(eq(events.eventType, query.eventType));
    }
    if (query.resolved !== undefined) {
      conditions.push(eq(events.resolved, query.resolved));
    }

    const results = await db.execute(
      sql`
        SELECT *,
               1 - (embedding <=> ${queryEmbedding}::vector) as similarity
        FROM events
        WHERE group_id = ${query.groupId}
          AND embedding_status = 'completed'
          AND (
            LOWER(normalized_title) LIKE ${'%' + query.query.toLowerCase() + '%'}
            OR LOWER(normalized_description) LIKE ${'%' + query.query.toLowerCase() + '%'}
            OR similarity > 0.65
          )
        ORDER BY similarity DESC
        LIMIT ${query.limit || 20}
      `,
    );

    return results.rows as Event[];
  }

  /**
   * Count events
   */
  async count(filter?: Partial<EventFilter>): Promise<number> {
    const db = getDb();
    const conditions = [];

    if (filter?.groupId) conditions.push(eq(events.groupId, filter.groupId));
    if (filter?.eventType) conditions.push(eq(events.eventType, filter.eventType));
    if (filter?.resolved !== undefined) conditions.push(eq(events.resolved, filter.resolved));

    const result = await db
      .select({ count: sql<number>`count(*)` })
      .from(events)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    return Number(result[0]?.count) || 0;
  }
}

export const eventRepository = new EventRepository();
