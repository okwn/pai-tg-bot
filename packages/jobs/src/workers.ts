import { Worker } from 'bullmq';
import { getRedisConnection, QUEUE_NAMES } from './queues.js';
import { processLLMResponse, processEmbeddingJob, processMemorySearch, processEventExtraction } from './processors.js';
import type { JobData } from './queues.js';

let workers: Worker[] = [];

/**
 * Create and start all workers
 */
export function createWorkers(): void {
  const redis = getRedisConnection();

  // LLM Response worker
  const llmWorker = new Worker<JobData>(
    QUEUE_NAMES.LLM_RESPONSE,
    async job => {
      console.log(`[LLM Worker] Processing job ${job.id}`);
      return processLLMResponse(job);
    },
    {
      connection: redis,
      concurrency: 5,
    }
  );

  llmWorker.on('completed', job => {
    console.log(`[LLM Worker] Job ${job.id} completed`);
  });

  llmWorker.on('failed', (job, err) => {
    console.error(`[LLM Worker] Job ${job?.id} failed:`, err.message);
  });

  // Embedding worker
  const embeddingWorker = new Worker<JobData>(
    QUEUE_NAMES.EMBEDDING,
    async job => {
      console.log(`[Embedding Worker] Processing job ${job.id}`);
      return processEmbeddingJob(job);
    },
    {
      connection: redis,
      concurrency: 3,
    }
  );

  embeddingWorker.on('completed', job => {
    console.log(`[Embedding Worker] Job ${job.id} completed`);
  });

  embeddingWorker.on('failed', (job, err) => {
    console.error(`[Embedding Worker] Job ${job?.id} failed:`, err.message);
  });

  // Memory search worker
  const memoryWorker = new Worker<JobData>(
    QUEUE_NAMES.MEMORY_SEARCH,
    async job => {
      console.log(`[Memory Worker] Processing job ${job.id}`);
      return processMemorySearch(job);
    },
    {
      connection: redis,
      concurrency: 2,
    }
  );

  memoryWorker.on('completed', job => {
    console.log(`[Memory Worker] Job ${job.id} completed`);
  });

  memoryWorker.on('failed', (job, err) => {
    console.error(`[Memory Worker] Job ${job?.id} failed:`, err.message);
  });

  // Event extraction worker
  const eventWorker = new Worker<JobData>(
    QUEUE_NAMES.EVENT_EXTRACTION,
    async job => {
      console.log(`[Event Worker] Processing job ${job.id}`);
      return processEventExtraction(job);
    },
    {
      connection: redis,
      concurrency: 2,
    }
  );

  eventWorker.on('completed', job => {
    console.log(`[Event Worker] Job ${job.id} completed`);
  });

  eventWorker.on('failed', (job, err) => {
    console.error(`[Event Worker] Job ${job?.id} failed:`, err.message);
  });

  workers.push(llmWorker, embeddingWorker, memoryWorker, eventWorker);

  console.log(`[Workers] Started ${workers.length} workers`);
}

/**
 * Close all workers gracefully
 */
export async function closeWorkers(): Promise<void> {
  await Promise.all(workers.map(w => w.close()));
  workers = [];
  console.log('[Workers] All workers closed');
}
