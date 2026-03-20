/**
 * OpenRouter API provider implementation
 * OpenRouter provides access to multiple LLM providers through a unified API
 */

import type { LLMMessage, LLMResponse, EmbeddingResponse, ChatOptions, ProviderCapabilities, RetryPolicy } from './interfaces.js';
import { DEFAULT_RETRY_POLICY } from './interfaces.js';
import { decrypt, sanitizeForLogging } from './encryption.js';
import { withRetry } from './utils.js';

interface OpenRouterMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenRouterChatCompletion {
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

interface OpenRouterEmbeddingResponse {
  data: Array<{ embedding: number[] }>;
  model: string;
}

export class OpenRouterProvider {
  name = 'openrouter';
  private encryptedApiKey: string;
  private _apiKey: string | null = null;

  constructor(encryptedApiKey: string) {
    this.encryptedApiKey = encryptedApiKey;
  }

  private get apiKey(): string {
    if (!this._apiKey) {
      this._apiKey = decrypt(this.encryptedApiKey);
    }
    return this._apiKey;
  }

  get capabilities(): ProviderCapabilities {
    return {
      streaming: true,
      embeddings: true,
      maxRetries: 3,
      defaultTimeout: 60000,
    };
  }

  private get baseUrl(): string {
    return 'https://openrouter.ai/api/v1';
  }

  async chat(
    messages: LLMMessage[],
    options: ChatOptions = {},
    retryPolicy: RetryPolicy = DEFAULT_RETRY_POLICY
  ): Promise<LLMResponse> {
    const startTime = Date.now();

    const openrouterMessages: OpenRouterMessage[] = messages.map(m => ({
      role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user',
      content: m.content,
    }));

    // OpenRouter uses provider/model format
    const model = options.model || 'anthropic/claude-sonnet-4-20250514';

    const fetchWithRetry = async (): Promise<LLMResponse> => {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
          'HTTP-Referer': 'https://pai-bot.local',
          'X-Title': 'Pai Telegram Bot',
        },
        body: JSON.stringify({
          model,
          messages: openrouterMessages,
          max_tokens: options.maxTokens || 1024,
          temperature: options.temperature ?? 0.7,
          top_p: options.topP,
          stop: options.stop,
          stream: false,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`OpenRouter API error: ${response.status} - ${sanitizeForLogging(error)}`);
      }

      const data: OpenRouterChatCompletion = await response.json();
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

    return withRetry(fetchWithRetry, retryPolicy, `OpenRouter.chat(${model})`);
  }

  async embed(
    text: string,
    model: string = 'openai/text-embedding-3-small',
    retryPolicy: RetryPolicy = DEFAULT_RETRY_POLICY
  ): Promise<EmbeddingResponse> {
    const fetchWithRetry = async (): Promise<EmbeddingResponse> => {
      const response = await fetch(`${this.baseUrl}/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model,
          input: text,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`OpenRouter Embedding API error: ${response.status} - ${sanitizeForLogging(error)}`);
      }

      const data: OpenRouterEmbeddingResponse = await response.json();

      return {
        embedding: data.data[0].embedding,
        model: data.model,
        provider: this.name,
      };
    };

    return withRetry(fetchWithRetry, retryPolicy, 'OpenRouter.embed');
  }

  /**
   * Check if the provider is available and credentials are valid
   */
  async healthCheck(): Promise<{ available: boolean; latencyMs?: number; error?: string }> {
    const startTime = Date.now();
    try {
      // Simple chat completion to verify credentials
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

  /**
   * List available models from OpenRouter
   */
  async listModels(): Promise<string[]> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
        },
      });
      if (!response.ok) return [];
      const data = await response.json();
      return data.data?.map((m: { id: string }) => m.id) || [];
    } catch {
      return [];
    }
  }
}
