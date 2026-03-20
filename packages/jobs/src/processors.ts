import { Job } from 'bullmq';
import { embed, chat, type LLMMessage } from '@pai/providers';
import { getDb } from '@pai/db';
import { jobs } from '@pai/db';
import { eq } from 'drizzle-orm';
import { eventExtractorService } from '@pai/core';
import type { JobData, LLMResponseJobData, EmbeddingJobData, EventExtractionJobData } from './queues.js';

/**
 * Process LLM response jobs
 */
export async function processLLMResponse(job: Job<JobData>): Promise<{ response: string }> {
  const data = job.data as LLMResponseJobData;

  await updateJobStatus(data.jobId, 'processing');

  try {
    const messages: LLMMessage[] = data.messages.map(m => ({
      role: m.role,
      content: m.content,
    }));

    const response = await chat(messages);

    await updateJobResult(data.jobId, { response: response.content }, 'completed');

    return { response: response.content };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    await updateJobStatus(data.jobId, 'failed', errorMessage);
    throw error;
  }
}

/**
 * Process embedding jobs (for standalone embedding generation)
 */
export async function processEmbeddingJob(job: Job<JobData>): Promise<{ embedding: number[]; model: string }> {
  const data = job.data as EmbeddingJobData;

  await updateJobStatus(data.jobId, 'processing');

  try {
    const result = await embed(data.content);

    await updateJobResult(data.jobId, {
      embedding: result.embedding,
      model: result.model,
    }, 'completed');

    return { embedding: result.embedding, model: result.model };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    await updateJobStatus(data.jobId, 'failed', errorMessage);
    throw error;
  }
}

/**
 * Process memory search jobs (placeholder for semantic search)
 */
export async function processMemorySearch(job: Job<JobData>): Promise<{ results: unknown[] }> {
  console.log('Processing memory search:', job.data);
  return { results: [] };
}

/**
 * Process event extraction jobs
 * Extracts events from message text asynchronously
 */
export async function processEventExtraction(job: Job<JobData>): Promise<{ extracted: number }> {
  const data = job.data as EventExtractionJobData;

  await updateJobStatus(data.jobId, 'processing');

  try {
    const extractedCount = await eventExtractorService.processMessage(
      data.groupId,
      data.telegramMessageId || '',
      data.content,
      data.userId
    );

    await updateJobResult(data.jobId, { extracted: extractedCount }, 'completed');

    console.log(`[Event Extraction] Extracted ${extractedCount} events from message ${data.telegramMessageId}`);

    return { extracted: extractedCount };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    await updateJobStatus(data.jobId, 'failed', errorMessage);
    throw error;
  }
}

// Helper to update job status
async function updateJobStatus(
  jobId: string,
  status: 'pending' | 'processing' | 'completed' | 'failed',
  error?: string
): Promise<void> {
  const db = getDb();

  await db
    .update(jobs)
    .set({
      status,
      error: error || null,
    })
    .where(eq(jobs.id, parseInt(jobId, 10)));
}

// Helper to update job result
async function updateJobResult(
  jobId: string,
  result: unknown,
  status: 'completed' | 'failed' = 'completed'
): Promise<void> {
  const db = getDb();

  await db
    .update(jobs)
    .set({
      status,
      result: JSON.stringify(result),
      completedAt: new Date(),
    })
    .where(eq(jobs.id, parseInt(jobId, 10)));
}
