import { memoryRepository, type MemoryFilter } from '../repositories/memory.repository.js';
import { embeddingService } from './embedding.service.js';
import type { Memory, MemoryScope } from '@pai/db';

export interface AddMemoryOptions {
  content: string;
  scope: MemoryScope;
  groupId?: number;
  telegramUserId?: string;
  source?: 'manual' | 'event' | 'auto_extracted';
  importance?: number;
  metadata?: Record<string, unknown>;
}

export interface MemoryResult {
  id: number;
  content: string;
  scope: MemoryScope;
  source: string;
  importance: number;
  createdAt: Date;
  similarity?: number;
}

export interface ListMemoriesResult {
  memories: MemoryResult[];
  total: number;
}

export interface RetrievalContext {
  groupId: number;
  telegramUserId?: string;
  query?: string;
  includeGlobal?: boolean;
  limit?: number;
}

export class MemoryService {
  /**
   * Add a new memory
   * Queues embedding generation asynchronously
   */
  async addMemory(options: AddMemoryOptions): Promise<MemoryResult> {
    const normalizedContent = this.normalizeText(options.content);

    // Create memory record
    const memory = await memoryRepository.create({
      scope: options.scope,
      groupId: options.groupId || null,
      telegramUserId: options.telegramUserId || null,
      content: options.content,
      normalizedContent,
      embeddingStatus: 'pending',
      source: options.source || 'manual',
      importance: options.importance || 1,
      metadata: JSON.stringify(options.metadata || {}),
    });

    // Queue embedding generation asynchronously
    const contentHash = embeddingService.getContentHash(options.content);
    const embeddingId = await embeddingService.queueEmbedding(
      'memory',
      memory.id.toString(),
      options.content,
      contentHash
    );

    // Update memory with embedding job ID
    await memoryRepository.update(memory.id, {
      embeddingJobId: embeddingId.toString(),
    });

    return this.toMemoryResult(memory);
  }

  /**
   * Get memory by ID
   */
  async getMemory(id: number): Promise<MemoryResult | null> {
    const memory = await memoryRepository.getById(id);
    if (!memory) return null;
    return this.toMemoryResult(memory);
  }

  /**
   * List memories with filters
   */
  async listMemories(
    groupId: number,
    scope?: MemoryScope,
    telegramUserId?: string,
    limit = 50,
    offset = 0
  ): Promise<ListMemoriesResult> {
    const filter: MemoryFilter = {
      scope,
      groupId,
      telegramUserId,
      limit,
      offset,
    };

    const memories = await memoryRepository.list(filter);
    const total = await memoryRepository.count(filter);

    return {
      memories: memories.map(m => this.toMemoryResult(m)),
      total,
    };
  }

  /**
   * List memories for a chat
   */
  async listChatMemories(groupId: number, limit = 50, offset = 0): Promise<ListMemoriesResult> {
    return this.listMemories(groupId, 'chat', undefined, limit, offset);
  }

  /**
   * List global memories
   */
  async listGlobalMemories(limit = 50, offset = 0): Promise<ListMemoriesResult> {
    const memories = await memoryRepository.getGlobal(limit);
    const total = await memoryRepository.count({ scope: 'global' });

    return {
      memories: memories.map(m => this.toMemoryResult(m)),
      total,
    };
  }

  /**
   * List user memories
   */
  async listUserMemories(telegramUserId: string, groupId?: number, limit = 20): Promise<ListMemoriesResult> {
    const memories = await memoryRepository.getByUser(telegramUserId, groupId, limit);
    const total = await memoryRepository.count({ scope: 'user', telegramUserId });

    return {
      memories: memories.map(m => this.toMemoryResult(m)),
      total,
    };
  }

  /**
   * Delete a memory
   */
  async deleteMemory(id: number): Promise<boolean> {
    return memoryRepository.delete(id);
  }

  /**
   * Delete multiple memories
   */
  async deleteMemories(ids: number[]): Promise<number> {
    return memoryRepository.deleteMany(ids);
  }

  /**
   * Retrieve relevant memories for context
   * Combines semantic search with recent memories
   */
  async retrieveForContext(context: RetrievalContext): Promise<MemoryResult[]> {
    const { groupId, telegramUserId, query, includeGlobal = true, limit = 10 } = context;

    let results: MemoryResult[] = [];

    if (query) {
      // Generate query embedding
      const embedding = await embeddingService.generateEmbedding(query);
      const queryEmbedding = embedding.embedding;

      // Hybrid search: semantic + keyword
      const memories = await memoryRepository.hybridSearch(
        groupId,
        queryEmbedding,
        query,
        limit
      );

      results = memories.map(m => this.toMemoryResult(m, true));
    } else {
      // Just get recent memories
      const memories = await memoryRepository.getRecentByChat(groupId, limit);
      results = memories.map(m => this.toMemoryResult(m));
    }

    // Include global memories if requested
    if (includeGlobal && !query) {
      const globalMemories = await memoryRepository.getGlobal(5);
      for (const gm of globalMemories) {
        results.push(this.toMemoryResult(gm));
      }
    }

    // Include user memories if provided
    if (telegramUserId && !query) {
      const userMemories = await memoryRepository.getByUser(telegramUserId, groupId, 5);
      for (const um of userMemories) {
        results.push(this.toMemoryResult(um));
      }
    }

    return results;
  }

  /**
   * Update memory importance
   */
  async updateImportance(id: number, importance: number): Promise<void> {
    await memoryRepository.update(id, { importance });
  }

  /**
   * Normalize text for search
   */
  private normalizeText(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Convert Memory to MemoryResult
   */
  private toMemoryResult(memory: Memory, withSimilarity = false): MemoryResult {
    return {
      id: memory.id,
      content: memory.content,
      scope: memory.scope as MemoryScope,
      source: memory.source || 'manual',
      importance: memory.importance || 1,
      createdAt: memory.createdAt,
      similarity: withSimilarity ? (memory as any).similarity : undefined,
    };
  }
}

export const memoryService = new MemoryService();
