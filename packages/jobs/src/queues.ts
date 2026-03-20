import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { loadConfig } from '@pai/config';

export const QUEUE_NAMES = {
  LLM_RESPONSE: 'llm-response',
  EMBEDDING: 'embedding',
  MEMORY_SEARCH: 'memory-search',
  EVENT_EXTRACTION: 'event-extraction',
} as const;

export type JobData = LLMResponseJobData | EmbeddingJobData | MemorySearchJobData | EventExtractionJobData;

export interface LLMResponseJobData {
  type: 'llm-response';
  jobId: string;
  groupId: number;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  context?: {
    userId?: string;
    userName?: string;
  };
}

export interface EmbeddingJobData {
  type: 'embedding';
  jobId: string;
  groupId: number;
  content: string;
  metadata?: Record<string, unknown>;
}

export interface MemorySearchJobData {
  type: 'memory-search';
  jobId: string;
  groupId: number;
  query: string;
  limit?: number;
}

export interface EventExtractionJobData {
  type: 'event-extraction';
  jobId: string;
  groupId: number;
  telegramChatId: string;
  telegramMessageId?: string;
  content: string;
  userId?: string;
}

let connection: Redis | null = null;
const queues: Map<string, Queue> = new Map();

/**
 * Get or create Redis connection
 */
export function getRedisConnection(): Redis {
  if (connection) return connection;

  const config = loadConfig();

  connection = new Redis({
    host: config.redis.host,
    port: config.redis.port,
    password: config.redis.password || undefined,
    maxRetriesPerRequest: null, // Required for BullMQ
  });

  connection.on('error', err => {
    console.error('Redis connection error:', err);
  });

  return connection;
}

/**
 * Create all queues
 */
export function createQueues(): void {
  const redis = getRedisConnection();

  // LLM Response queue - for processing chat completions
  const llmQueue = new Queue(QUEUE_NAMES.LLM_RESPONSE, {
    connection: redis,
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 1000,
      },
      removeOnComplete: 100,
      removeOnFail: 1000,
    },
  });
  queues.set(QUEUE_NAMES.LLM_RESPONSE, llmQueue);

  // Embedding queue - for generating embeddings
  const embeddingQueue = new Queue(QUEUE_NAMES.EMBEDDING, {
    connection: redis,
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 1000,
      },
      removeOnComplete: 100,
      removeOnFail: 1000,
    },
  });
  queues.set(QUEUE_NAMES.EMBEDDING, embeddingQueue);

  // Memory search queue - for semantic memory lookups
  const memoryQueue = new Queue(QUEUE_NAMES.MEMORY_SEARCH, {
    connection: redis,
    defaultJobOptions: {
      attempts: 2,
      backoff: {
        type: 'exponential',
        delay: 500,
      },
      removeOnComplete: 50,
      removeOnFail: 500,
    },
  });
  queues.set(QUEUE_NAMES.MEMORY_SEARCH, memoryQueue);

  // Event extraction queue - for extracting events from messages
  const eventQueue = new Queue(QUEUE_NAMES.EVENT_EXTRACTION, {
    connection: redis,
    defaultJobOptions: {
      attempts: 2,
      backoff: {
        type: 'exponential',
        delay: 1000,
      },
      removeOnComplete: 100,
      removeOnFail: 500,
    },
  });
  queues.set(QUEUE_NAMES.EVENT_EXTRACTION, eventQueue);
}

/**
 * Get a queue by name
 */
export function getQueue(name: string): Queue | undefined {
  return queues.get(name);
}

/**
 * Close all queues
 */
export async function closeQueues(): Promise<void> {
  await Promise.all(
    Array.from(queues.values()).map(queue => queue.close())
  );
  queues.clear();
  if (connection) {
    await connection.quit();
    connection = null;
  }
}
