/**
 * Generic OpenAI-compatible API provider implementation
 * Can be used with any provider that follows the OpenAI API format
 * (Ollama, LM Studio, LocalAI, vLLM, etc.)
 */

import type { LLMMessage, LLMResponse, EmbeddingResponse, ChatOptions, ProviderCapabilities, RetryPolicy } from './interfaces.js';
import { DEFAULT_RETRY_POLICY } from './interfaces.js';
import { decrypt, sanitizeForLogging } from './encryption.js';
import { withRetry } from './utils.js';

export interface OpenAICompatibleConfig {
  name: string;
  baseUrl: string;
  apiKey?: string; // Optional for local providers
  defaultModel: string;
  capabilities?: Partial<ProviderCapabilities>;
}

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenAIChatCompletion {
  id: string;
  model: string;
  choices: Array<{
    message: { role: string; content: string };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface OpenAIEmbeddingResponse {
  data: Array<{ embedding: number[] }>;
  model: string;
}

export class OpenAICompatibleProvider {
  name: string;
  private config: OpenAICompatibleConfig;
  private encryptedApiKey: string | null = null;
  private _apiKey: string | null = null;

  constructor(config: OpenAICompatibleConfig & { encryptedApiKey?: string }) {
    this.name = config.name;
    this.config = config;
    if (config.encryptedApiKey) {
      this.encryptedApiKey = config.encryptedApiKey;
    } else if (config.apiKey) {
      this._apiKey = config.apiKey;
    }
  }

  private get apiKey(): string | undefined {
    if (this._apiKey) return this._apiKey;
    if (this.encryptedApiKey) {
      this._apiKey = decrypt(this.encryptedApiKey);
      return this._apiKey;
    }
    return undefined;
  }

  get capabilities(): ProviderCapabilities {
    return {
      streaming: true,
      embeddings: true,
      maxRetries: 3,
      defaultTimeout: 60000,
      ...this.config.capabilities,
    };
  }

  private get baseUrl(): string {
    return this.config.baseUrl.replace(/\/$/, '');
  }

  async chat(
    messages: LLMMessage[],
    options: ChatOptions = {},
    retryPolicy: RetryPolicy = DEFAULT_RETRY_POLICY
  ): Promise<LLMResponse> {
    const startTime = Date.now();

    const openAIMessages: OpenAIMessage[] = messages.map(m => ({
      role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user',
      content: m.content,
    }));

    const model = options.model || this.config.defaultModel;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.apiKey) {
      headers['Authorization'] = `Bearer ${this.apiKey}`;
    }

    const fetchWithRetry = async (): Promise<LLMResponse> => {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages: openAIMessages,
          max_tokens: options.maxTokens || 1024,
          temperature: options.temperature ?? 0.7,
          top_p: options.topP,
          stop: options.stop,
          stream: false,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`${this.name} API error: ${response.status} - ${sanitizeForLogging(error)}`);
      }

      const data: OpenAIChatCompletion = await response.json();
      const choice = data.choices[0];

      return {
        content: choice.message.content,
        model: data.model,
        provider: this.name,
        latencyMs: Date.now() - startTime,
        usage: {
          inputTokens: data.usage.prompt_tokens,
          outputTokens: data.usage.completion_tokens,
        },
      };
    };

    return withRetry(fetchWithRetry, retryPolicy, `${this.name}.chat(${model})`);
  }

  async embed(
    text: string,
    model?: string,
    retryPolicy: RetryPolicy = DEFAULT_RETRY_POLICY
  ): Promise<EmbeddingResponse> {
    const embeddingModel = model || this.config.defaultModel;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.apiKey) {
      headers['Authorization'] = `Bearer ${this.apiKey}`;
    }

    const fetchWithRetry = async (): Promise<EmbeddingResponse> => {
      const response = await fetch(`${this.baseUrl}/embeddings`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: embeddingModel,
          input: text,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`${this.name} Embedding API error: ${response.status} - ${sanitizeForLogging(error)}`);
      }

      const data: OpenAIEmbeddingResponse = await response.json();

      return {
        embedding: data.data[0].embedding,
        model: data.model,
        provider: this.name,
      };
    };

    return withRetry(fetchWithRetry, retryPolicy, `${this.name}.embed`);
  }

  /**
   * Check if the provider is available
   */
  async healthCheck(): Promise<{ available: boolean; latencyMs?: number; error?: string }> {
    const startTime = Date.now();
    try {
      await this.chat([{ role: 'user', content: 'ping' }], { maxTokens: 5 });
      return { available: true, latencyMs: Date.now() - startTime };
    } catch (error) {
      return {
        available: false,
        latencyMs: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}

/**
 * Create a new OpenAI-compatible provider instance
 */
export function createOpenAICompatibleProvider(config: OpenAICompatibleConfig & { encryptedApiKey?: string }): OpenAICompatibleProvider {
  return new OpenAICompatibleProvider(config);
}
