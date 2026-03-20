/**
 * Provider interface types and latency mode definitions
 */

export interface LLMMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface LLMResponse {
  content: string;
  model: string;
  provider: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
  };
  latencyMs?: number;
}

export interface EmbeddingResponse {
  embedding: number[];
  model: string;
  provider: string;
}

// Latency modes
export type LatencyMode = 'ultra' | 'balanced' | 'quality';

export interface LatencyConfig {
  mode: LatencyMode;
  timeoutMs: number;
  maxRetries: number;
  preferFastest: boolean;
}

// Provider model info
export interface ModelInfo {
  name: string;
  provider: string;
  contextWindow: number;
  supportsStreaming: boolean;
  avgLatencyMs?: number;
  costPer1kInput?: number;
  costPer1kOutput?: number;
}

// Provider capabilities
export interface ProviderCapabilities {
  streaming: boolean;
  embeddings: boolean;
  maxRetries: number;
  defaultTimeout: number;
}

// Provider status for health checks
export interface ProviderStatus {
  provider: string;
  available: boolean;
  latencyMs?: number;
  error?: string;
  lastChecked: Date;
}

// Request options
export interface ChatOptions {
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  stop?: string[];
  stream?: boolean;
}

// Provider configuration (without sensitive data)
export interface ProviderConfig {
  name: string;
  baseUrl?: string;
  models: string[];
  defaultModel: string;
  capabilities: ProviderCapabilities;
}

// Retry policy
export interface RetryPolicy {
  maxAttempts: number;
  initialDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
}

// Default retry policy
export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 3,
  initialDelayMs: 500,
  maxDelayMs: 5000,
  backoffMultiplier: 2,
};

// Default latency configs per mode
export const LATENCY_CONFIGS: Record<LatencyMode, LatencyConfig> = {
  ultra: {
    mode: 'ultra',
    timeoutMs: 10000,
    maxRetries: 2,
    preferFastest: true,
  },
  balanced: {
    mode: 'balanced',
    timeoutMs: 30000,
    maxRetries: 3,
    preferFastest: false,
  },
  quality: {
    mode: 'quality',
    timeoutMs: 120000,
    maxRetries: 3,
    preferFastest: false,
  },
};

// Model latency rankings (lower is faster)
// These are approximate and should be updated with real data
export const MODEL_LATENCIES: Record<string, ModelInfo> = {
  // Groq models (very fast)
  'groq/llama-3.3-70b-versatile': {
    name: 'llama-3.3-70b-versatile',
    provider: 'groq',
    contextWindow: 128000,
    supportsStreaming: true,
    avgLatencyMs: 800,
    costPer1kInput: 0,
    costPer1kOutput: 0.0007,
  },
  'groq/llama-3.1-8b-instant': {
    name: 'llama-3.1-8b-instant',
    provider: 'groq',
    contextWindow: 128000,
    supportsStreaming: true,
    avgLatencyMs: 400,
    costPer1kInput: 0.00005,
    costPer1kOutput: 0.00008,
  },
  'groq/mixtral-8x7b-32768': {
    name: 'mixtral-8x7b-32768',
    provider: 'groq',
    contextWindow: 32768,
    supportsStreaming: true,
    avgLatencyMs: 600,
    costPer1kInput: 0.00024,
    costPer1kOutput: 0.00024,
  },
  // OpenRouter models
  'openrouter/anthropic/claude-sonnet-4-20250514': {
    name: 'claude-sonnet-4-20250514',
    provider: 'openrouter',
    contextWindow: 200000,
    supportsStreaming: true,
    avgLatencyMs: 1500,
    costPer1kInput: 0.003,
    costPer1kOutput: 0.015,
  },
  'openrouter/openai/gpt-4o-mini': {
    name: 'gpt-4o-mini',
    provider: 'openrouter',
    contextWindow: 128000,
    supportsStreaming: true,
    avgLatencyMs: 800,
    costPer1kInput: 0.00015,
    costPer1kOutput: 0.0006,
  },
  'openrouter/google/gemini-pro-1.5': {
    name: 'gemini-pro-1.5',
    provider: 'openrouter',
    contextWindow: 2000000,
    supportsStreaming: true,
    avgLatencyMs: 1000,
    costPer1kInput: 0.000125,
    costPer1kOutput: 0.0005,
  },
  // OpenAI direct
  'openai/gpt-4o-mini': {
    name: 'gpt-4o-mini',
    provider: 'openai',
    contextWindow: 128000,
    supportsStreaming: true,
    avgLatencyMs: 900,
    costPer1kInput: 0.00015,
    costPer1kOutput: 0.0006,
  },
  'openai/gpt-4o': {
    name: 'gpt-4o',
    provider: 'openai',
    contextWindow: 128000,
    supportsStreaming: true,
    avgLatencyMs: 2000,
    costPer1kInput: 0.0025,
    costPer1kOutput: 0.01,
  },
  // Anthropic direct
  'anthropic/claude-sonnet-4-20250514': {
    name: 'claude-sonnet-4-20250514',
    provider: 'anthropic',
    contextWindow: 200000,
    supportsStreaming: true,
    avgLatencyMs: 1500,
    costPer1kInput: 0.003,
    costPer1kOutput: 0.015,
  },
  'anthropic/claude-3-5-sonnet-20241022': {
    name: 'claude-3-5-sonnet-20241022',
    provider: 'anthropic',
    contextWindow: 200000,
    supportsStreaming: true,
    avgLatencyMs: 1800,
    costPer1kInput: 0.003,
    costPer1kOutput: 0.015,
  },
};

/**
 * Get sorted models by latency (fastest first)
 */
export function getModelsByLatency(provider?: string): ModelInfo[] {
  const allModels = Object.values(MODEL_LATENCIES);
  if (provider) {
    return allModels
      .filter(m => m.provider === provider)
      .sort((a, b) => (a.avgLatencyMs || 9999) - (b.avgLatencyMs || 9999));
  }
  return allModels.sort((a, b) => (a.avgLatencyMs || 9999) - (b.avgLatencyMs || 9999));
}
