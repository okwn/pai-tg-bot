/**
 * Provider utilities: retry logic, timeout handling, and error classes
 */

import type { RetryPolicy } from './interfaces.js';
import { sanitizeForLogging } from './encryption.js';

/**
 * Custom error for provider failures
 */
export class ProviderError extends Error {
  constructor(
    message: string,
    public provider: string,
    public statusCode?: number,
    public isRetryable: boolean = false
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

/**
 * Custom error for timeout errors
 */
export class ProviderTimeoutError extends Error {
  constructor(
    message: string,
    public provider: string,
    public timeoutMs: number
  ) {
    super(message);
    this.name = 'ProviderTimeoutError';
  }
}

/**
 * Custom error for when all retries are exhausted
 */
export class ProviderExhaustedError extends Error {
  constructor(
    message: string,
    public provider: string,
    public attempts: number,
    public lastError?: Error
  ) {
    super(message);
    this.name = 'ProviderExhaustedError';
  }
}

/**
 * Sleep for a specified duration
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Calculate delay with exponential backoff and jitter
 */
export function calculateBackoff(
  attempt: number,
  policy: RetryPolicy
): number {
  const exponentialDelay = Math.min(
    policy.initialDelayMs * Math.pow(policy.backoffMultiplier, attempt),
    policy.maxDelayMs
  );
  // Add jitter (0-25% of delay)
  const jitter = exponentialDelay * Math.random() * 0.25;
  return exponentialDelay + jitter;
}

/**
 * Check if an error is retryable
 */
export function isRetryableError(error: Error): boolean {
  // Network errors are retryable
  if (error.message.includes('ECONNREFUSED') ||
      error.message.includes('ETIMEDOUT') ||
      error.message.includes('ENOTFOUND') ||
      error.message.includes('network')) {
    return true;
  }

  // 429 Too Many Requests and 5xx errors are retryable
  if (error instanceof ProviderError && error.isRetryable) {
    return true;
  }

  // Timeout errors are retryable
  if (error instanceof ProviderTimeoutError) {
    return true;
  }

  return false;
}

/**
 * Execute a function with retry logic
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  policy: RetryPolicy,
  operationName: string
): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt < policy.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      // If this was the last attempt, throw exhausted error
      if (attempt === policy.maxAttempts - 1) {
        throw new ProviderExhaustedError(
          `${operationName} failed after ${policy.maxAttempts} attempts: ${sanitizeForLogging(lastError.message)}`,
          operationName.split('.')[0],
          policy.maxAttempts,
          lastError
        );
      }

      // If not retryable, throw immediately
      if (!isRetryableError(lastError)) {
        throw lastError;
      }

      // Wait before retrying
      const delay = calculateBackoff(attempt, policy);
      await sleep(delay);
    }
  }

  // This shouldn't be reached, but TypeScript needs it
  throw lastError || new Error(`${operationName} failed`);
}

/**
 * Execute a function with a timeout
 */
export async function withTimeout<T>(
  fn: () => Promise<T>,
  timeoutMs: number,
  provider: string,
  operationName?: string
): Promise<T> {
  const name = operationName || provider;

  let timeoutId: ReturnType<typeof setTimeout>;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new ProviderTimeoutError(
        `${name} timed out after ${timeoutMs}ms`,
        provider,
        timeoutMs
      ));
    }, timeoutMs);
  });

  try {
    const result = await Promise.race([fn(), timeoutPromise]);
    clearTimeout(timeoutId!);
    return result;
  } catch (error) {
    clearTimeout(timeoutId!);
    throw error;
  }
}

/**
 * Combine retry and timeout logic
 */
export async function withRetryAndTimeout<T>(
  fn: () => Promise<T>,
  policy: RetryPolicy,
  timeoutMs: number,
  provider: string,
  operationName?: string
): Promise<T> {
  return withRetry(
    () => withTimeout(fn, timeoutMs, provider, operationName),
    policy,
    operationName || provider
  );
}

/**
 * Parse provider and model from a string like "groq/llama-3.3-70b-versatile"
 */
export function parseProviderModel(providerModel: string): { provider: string; model: string } | null {
  const parts = providerModel.split('/');
  if (parts.length >= 2) {
    return {
      provider: parts[0],
      model: parts.slice(1).join('/'),
    };
  }
  return null;
}

/**
 * Format provider and model into a string
 */
export function formatProviderModel(provider: string, model: string): string {
  return `${provider}/${model}`;
}
