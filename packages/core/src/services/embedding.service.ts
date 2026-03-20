import { getDb } from '@pai/db';
import { embeddings, type NewEmbedding, type EmbeddingStatus } from '@pai/db';
import { eq, sql } from 'drizzle-orm';
import { embed } from '@pai/providers';

export interface EmbeddingResult {
  id: number;
  embedding: number[];
  model: string;
}

/**
 * Embedding service - abstraction for vector embedding generation
 * Queues embedding jobs instead of computing inline
 */
export class EmbeddingService {
  /**
   * Queue an embedding job for async processing
   * Returns the embedding record ID for tracking
   */
  async queueEmbedding(
    sourceType: 'memory' | 'event' | 'message',
    sourceId: string,
    content: string,
    contentHash?: string
  ): Promise<number> {
    const db = getDb();

    // Check for existing embedding with same hash
    if (contentHash) {
      const [existing] = await db
        .select()
        .from(embeddings)
        .where(
          sql`${embeddings.sourceType} = ${sourceType}
              AND ${embeddings.sourceId} = ${sourceId}
              AND ${embeddings.contentHash} = ${contentHash}`
        );

      if (existing && existing.status === 'completed') {
        return existing.id;
      }
    }

    // Create embedding record
    const [record] = await db
      .insert(embeddings)
      .values({
        sourceType,
        sourceId,
        content,
        contentHash,
        status: 'pending',
      })
      .returning();

    return record.id;
  }

  /**
   * Get embedding record
   */
  async getEmbeddingRecord(id: number): Promise<{ id: number; status: EmbeddingStatus; embedding?: number[] } | null> {
    const db = getDb();
    const [record] = await db.select().from(embeddings).where(eq(embeddings.id, id));
    return record || null;
  }

  /**
   * Generate embedding for content (called by worker)
   */
  async generateEmbedding(content: string): Promise<EmbeddingResult> {
    const result = await embed(content);
    return {
      id: 0, // Will be set by caller
      embedding: result.embedding,
      model: result.model,
    };
  }

  /**
   * Update embedding record with result
   */
  async completeEmbedding(id: number, embedding: number[], model: string): Promise<void> {
    const db = getDb();
    await db
      .update(embeddings)
      .set({
        embedding,
        embeddingModel: model,
        status: 'completed',
        completedAt: new Date(),
      })
      .where(eq(embeddings.id, id));
  }

  /**
   * Mark embedding as failed
   */
  async failEmbedding(id: number, error: string): Promise<void> {
    const db = getDb();
    await db
      .update(embeddings)
      .set({
        status: 'failed',
        error,
      })
      .where(eq(embeddings.id, id));
  }

  /**
   * Get pending embeddings for processing
   */
  async getPendingEmbeddings(limit = 100): Promise<Array<{
    id: number;
    sourceType: string;
    sourceId: string;
    content: string;
    attempts: number;
  }>> {
    const db = getDb();

    const results = await db.execute(sql`
      SELECT id, source_type, source_id, content, attempts
      FROM embeddings
      WHERE status = 'pending'
        AND attempts < 3
      ORDER BY created_at ASC
      LIMIT ${limit}
    `);

    return results.rows as any[];
  }

  /**
   * Increment attempt counter
   */
  async incrementAttempts(id: number): Promise<void> {
    const db = getDb();
    await db
      .update(embeddings)
      .set({
        attempts: sql`${embeddings.attempts} + 1`,
        status: 'processing',
      })
      .where(eq(embeddings.id, id));
  }

  /**
   * Delete embedding record
   */
  async deleteEmbedding(id: number): Promise<void> {
    const db = getDb();
    await db.delete(embeddings).where(eq(embeddings.id, id));
  }

  /**
   * Get embedding hash for content deduplication
   */
  getContentHash(content: string): string {
    // Simple hash for deduplication - in production use a proper hash
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash).toString(16);
  }
}

export const embeddingService = new EmbeddingService();
