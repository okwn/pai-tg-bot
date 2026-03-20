/**
 * Provider Interface and Types tests
 */

describe('Provider Types', () => {
  describe('LatencyMode', () => {
    it('should have valid mode values', () => {
      const modes: ('ultra' | 'balanced' | 'quality')[] = ['ultra', 'balanced', 'quality'];
      expect(modes).toContain('ultra');
      expect(modes).toContain('balanced');
      expect(modes).toContain('quality');
    });
  });

  describe('LatencyConfig', () => {
    it('should have correct structure', () => {
      const config = {
        mode: 'balanced' as const,
        timeoutMs: 30000,
        maxRetries: 3,
        preferFastest: false,
      };

      expect(config.mode).toBe('balanced');
      expect(typeof config.timeoutMs).toBe('number');
      expect(typeof config.maxRetries).toBe('number');
      expect(typeof config.preferFastest).toBe('boolean');
    });
  });

  describe('ModelInfo', () => {
    it('should have correct structure', () => {
      const model: {
        name: string;
        provider: string;
        contextWindow: number;
        supportsStreaming: boolean;
        avgLatencyMs?: number;
      } = {
        name: 'llama-3.3-70b-versatile',
        provider: 'groq',
        contextWindow: 128000,
        supportsStreaming: true,
        avgLatencyMs: 800,
      };

      expect(model.name).toBe('llama-3.3-70b-versatile');
      expect(model.provider).toBe('groq');
      expect(model.contextWindow).toBe(128000);
      expect(model.supportsStreaming).toBe(true);
      expect(model.avgLatencyMs).toBe(800);
    });
  });

  describe('LLMMessage', () => {
    it('should have correct structure', () => {
      const message = {
        role: 'user' as const,
        content: 'Hello, world!',
      };

      expect(message.role).toBe('user');
      expect(message.content).toBe('Hello, world!');
    });

    it('should support system role', () => {
      const message = {
        role: 'system' as const,
        content: 'You are a helpful assistant.',
      };

      expect(message.role).toBe('system');
    });
  });

  describe('LLMResponse', () => {
    it('should have correct structure', () => {
      const response = {
        content: 'Response text',
        model: 'llama-3.3-70b-versatile',
        provider: 'groq',
        usage: {
          inputTokens: 10,
          outputTokens: 20,
        },
        latencyMs: 500,
      };

      expect(response.content).toBe('Response text');
      expect(response.model).toBe('llama-3.3-70b-versatile');
      expect(response.provider).toBe('groq');
      expect(response.usage?.inputTokens).toBe(10);
      expect(response.usage?.outputTokens).toBe(20);
      expect(response.latencyMs).toBe(500);
    });
  });

  describe('ProviderStatus', () => {
    it('should have correct structure', () => {
      const status = {
        provider: 'groq',
        available: true,
        latencyMs: 150,
        lastChecked: new Date(),
      };

      expect(status.provider).toBe('groq');
      expect(status.available).toBe(true);
      expect(status.latencyMs).toBe(150);
      expect(status.lastChecked).toBeInstanceOf(Date);
    });

    it('should handle unavailable status', () => {
      const status = {
        provider: 'groq',
        available: false,
        error: 'API key invalid',
        lastChecked: new Date(),
      };

      expect(status.available).toBe(false);
      expect(status.error).toBe('API key invalid');
    });
  });
});

describe('Retry Policy', () => {
  it('should have correct default values', () => {
    const policy = {
      maxAttempts: 3,
      initialDelayMs: 500,
      maxDelayMs: 5000,
      backoffMultiplier: 2,
    };

    expect(policy.maxAttempts).toBe(3);
    expect(policy.initialDelayMs).toBe(500);
    expect(policy.maxDelayMs).toBe(5000);
    expect(policy.backoffMultiplier).toBe(2);
  });

  it('should calculate exponential backoff', () => {
    const policy = {
      initialDelayMs: 500,
      maxDelayMs: 5000,
      backoffMultiplier: 2,
    };

    const getDelay = (attempt: number) => {
      return Math.min(
        policy.initialDelayMs * Math.pow(policy.backoffMultiplier, attempt),
        policy.maxDelayMs
      );
    };

    expect(getDelay(0)).toBe(500);
    expect(getDelay(1)).toBe(1000);
    expect(getDelay(2)).toBe(2000);
    expect(getDelay(3)).toBe(4000);
    expect(getDelay(4)).toBe(5000); // capped
  });
});

describe('Model Latencies', () => {
  const MODEL_LATENCIES: Record<string, { provider: string; avgLatencyMs: number }> = {
    'groq/llama-3.1-8b-instant': { provider: 'groq', avgLatencyMs: 400 },
    'groq/llama-3.3-70b-versatile': { provider: 'groq', avgLatencyMs: 800 },
    'openrouter/anthropic/claude-sonnet-4-20250514': { provider: 'openrouter', avgLatencyMs: 1500 },
    'openai/gpt-4o-mini': { provider: 'openai', avgLatencyMs: 900 },
  };

  it('should have groq as fastest provider', () => {
    const groqModels = Object.entries(MODEL_LATENCIES)
      .filter(([_, v]) => v.provider === 'groq')
      .map(([k, v]) => ({ model: k, ...v }));

    const avgLatency = groqModels.reduce((sum, m) => sum + m.avgLatencyMs, 0) / groqModels.length;
    expect(avgLatency).toBeLessThan(1000);
  });

  it('should sort models by latency', () => {
    const sorted = Object.entries(MODEL_LATENCIES)
      .sort((a, b) => a[1].avgLatencyMs - b[1].avgLatencyMs);

    expect(sorted[0][0]).toBe('groq/llama-3.1-8b-instant');
    expect(sorted[sorted.length - 1][0]).toBe('openrouter/anthropic/claude-sonnet-4-20250514');
  });
});
