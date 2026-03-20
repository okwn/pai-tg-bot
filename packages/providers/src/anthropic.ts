import { loadConfig, type AnthropicConfig } from '@pai/config';
import type { LLMMessage, LLMResponse, EmbeddingResponse, LLMProvider } from './index.js';

interface AnthropicMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface AnthropicResponse {
  content: Array<{ type: string; text?: string }>;
  model: string;
  usage: { input_tokens: number; output_tokens: number };
}

export class AnthropicProvider implements LLMProvider {
  name = 'anthropic';
  private config: AnthropicConfig;

  constructor() {
    const fullConfig = loadConfig();
    this.config = fullConfig.anthropic;
  }

  private get apiKey(): string {
    if (!this.config.apiKey) {
      throw new Error('ANTHROPIC_API_KEY is not configured');
    }
    return this.config.apiKey;
  }

  async chat(messages: LLMMessage[], options?: Record<string, unknown>): Promise<LLMResponse> {
    const systemPrompt = messages.find(m => m.role === 'system')?.content;
    const conversationMessages = messages.filter(m => m.role !== 'system') as AnthropicMessage[];

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: this.config.model,
        max_tokens: options?.maxTokens || 1024,
        system: systemPrompt,
        messages: conversationMessages,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Anthropic API error: ${response.status} - ${error}`);
    }

    const data: AnthropicResponse = await response.json();
    const text = data.content.find(c => c.type === 'text')?.text || '';

    return {
      content: text,
      model: data.model,
      usage: {
        inputTokens: data.usage.input_tokens,
        outputTokens: data.usage.output_tokens,
      },
    };
  }

  async embed(_text: string): Promise<EmbeddingResponse> {
    // Anthropic doesn't have an embedding API, use a placeholder
    // In production, you would use a separate embedding service
    throw new Error('Anthropic provider does not support embeddings. Use OpenAI for embeddings.');
  }
}
