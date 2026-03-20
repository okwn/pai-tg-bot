/**
 * Groq API provider implementation
 * Groq provides fast inference with Llama, Mixtral, and Gemma models
 */

import type { LLMMessage, LLMResponse, EmbeddingResponse, ChatOptions, ProviderCapabilities, RetryPolicy } from './interfaces.js';
import { DEFAULT_RETRY_POLICY } from './interfaces.js';
import { decrypt, sanitizeForLogging } from './encryption.js';
import { withRetry } from './utils.js';

interface GroqMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface GroqChatCompletion {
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

interface GroqEmbeddingResponse {
  data: Array<{ embedding: number[] }>;
  model: string;
}

export class GroqProvider {
  name = 'groq';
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
      defaultTimeout: 30000,
    };
  }

  private get baseUrl(): string {
    return 'https://api.groq.com/openai/v1';
  }

  async chat(
    messages: LLMMessage[],
    options: ChatOptions = {},
    retryPolicy: RetryPolicy = DEFAULT_RETRY_POLICY
  ): Promise<LLMResponse> {
    const startTime = Date.now();

    const groqMessages: GroqMessage[] = messages.map(m => ({
      role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user',
      content: m.content,
    }));

    const model = options.model || 'llama-3.3-70b-versatile';

    const fetchWithRetry = async (): Promise<LLMResponse> => {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: groqMessages,
          max_tokens: options.maxTokens || 1024,
          temperature: options.temperature ?? 0.7,
          top_p: options.topP,
          stop: options.stop,
          stream: false,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Groq API error: ${response.status} - ${sanitizeForLogging(error)}`);
      }

      const data: GroqChatCompletion = await response.json();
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

    return withRetry(fetchWithRetry, retryPolicy, `Groq.chat(${model})`);
  }

  async embed(
    text: string,
    model: string = 'llama-3.3-70b-versatile',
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
          model: 'llama-3.3-70b-versatile',
          input: text,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Groq Embedding API error: ${response.status} - ${sanitizeForLogging(error)}`);
      }

      const data: GroqEmbeddingResponse = await response.json();

      return {
        embedding: data.data[0].embedding,
        model: data.model,
        provider: this.name,
      };
    };

    return withRetry(fetchWithRetry, retryPolicy, 'Groq.embed');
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
}
