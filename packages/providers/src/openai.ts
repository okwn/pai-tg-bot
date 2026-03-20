import { loadConfig, type OpenAIConfig } from '@pai/config';
import type { LLMMessage, LLMResponse, EmbeddingResponse, LLMProvider } from './index.js';

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenAIChatResponse {
  choices: Array<{
    message: { role: string; content: string };
    finish_reason: string;
  }>;
  model: string;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}

interface OpenAIEmbeddingResponse {
  data: Array<{ embedding: number[] }>;
  model: string;
}

export class OpenAIProvider implements LLMProvider {
  name = 'openai';
  private config: OpenAIConfig;

  constructor() {
    const fullConfig = loadConfig();
    this.config = fullConfig.openai;
  }

  private get apiKey(): string {
    if (!this.config.apiKey) {
      throw new Error('OPENAI_API_KEY is not configured');
    }
    return this.config.apiKey;
  }

  async chat(messages: LLMMessage[], options?: Record<string, unknown>): Promise<LLMResponse> {
    const openAIMessages: OpenAIMessage[] = messages.map(m => ({
      role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user',
      content: m.content,
    }));

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: openAIMessages,
        max_tokens: options?.maxTokens || 1024,
        temperature: options?.temperature || 0.7,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error: ${response.status} - ${error}`);
    }

    const data: OpenAIChatResponse = await response.json();
    const choice = data.choices[0];

    return {
      content: choice.message.content,
      model: data.model,
      usage: {
        inputTokens: data.usage.prompt_tokens,
        outputTokens: data.usage.completion_tokens,
      },
    };
  }

  async embed(text: string): Promise<EmbeddingResponse> {
    const response = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: 'text-embedding-3-small',
        input: text,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI Embedding API error: ${response.status} - ${error}`);
    }

    const data: OpenAIEmbeddingResponse = await response.json();

    return {
      embedding: data.data[0].embedding,
      model: data.model,
    };
  }
}
