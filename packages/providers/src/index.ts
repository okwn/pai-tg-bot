/**
 * Providers package - Multi-provider LLM routing and abstraction
 */

// Re-export interfaces
export {
  type LLMMessage,
  type LLMResponse,
  type EmbeddingResponse,
  type LatencyMode,
  type LatencyConfig,
  type ModelInfo,
  type ProviderCapabilities,
  type ProviderStatus,
  type ChatOptions,
  type ProviderConfig,
  type RetryPolicy,
  DEFAULT_RETRY_POLICY,
  LATENCY_CONFIGS,
  MODEL_LATENCIES,
  getModelsByLatency,
} from './interfaces.js';

// Re-export encryption utilities
export {
  encrypt,
  decrypt,
  generateEncryptionKey,
  sanitizeForLogging,
  looksLikeApiKey,
  sanitizeObject,
} from './encryption.js';

// Re-export utilities
export {
  ProviderError,
  ProviderTimeoutError,
  ProviderExhaustedError,
  withRetry,
  withTimeout,
  withRetryAndTimeout,
  isRetryableError,
  parseProviderModel,
  formatProviderModel,
} from './utils.js';

// Re-export providers
export { GroqProvider } from './groq.provider.js';
export { OpenRouterProvider } from './openrouter.provider.js';
export { OpenAICompatibleProvider, createOpenAICompatibleProvider, type OpenAICompatibleConfig } from './openai-compatible.provider.js';

// Re-export router
export {
  chatWithRouter,
  getAllProviderStatuses,
  getRouterInfo,
  setEncryptedApiKey,
} from './router.js';

// Legacy exports for backward compatibility
export { loadConfig, type Config } from '@pai/config';

export interface LLMProvider {
  name: string;
  chat(messages: LLMMessage[], options?: Record<string, unknown>): Promise<LLMResponse>;
  embed(text: string): Promise<EmbeddingResponse>;
}
