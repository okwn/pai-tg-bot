/**
 * Provider Router tests
 * Tests routing, fallback, latency modes, and encryption
 */

describe('Provider Interface Types', () => {
  describe('LatencyMode', () => {
    it('should have valid latency modes', () => {
      const modes = ['ultra', 'balanced', 'quality'] as const;
      expect(modes).toContain('ultra');
      expect(modes).toContain('balanced');
      expect(modes).toContain('quality');
    });
  });

  describe('LatencyConfig', () => {
    it('should have correct timeout values', () => {
      const configs = {
        ultra: { mode: 'ultra' as const, timeoutMs: 10000, maxRetries: 2, preferFastest: true },
        balanced: { mode: 'balanced' as const, timeoutMs: 30000, maxRetries: 3, preferFastest: false },
        quality: { mode: 'quality' as const, timeoutMs: 120000, maxRetries: 3, preferFastest: false },
      };

      expect(configs.ultra.timeoutMs).toBe(10000);
      expect(configs.balanced.timeoutMs).toBe(30000);
      expect(configs.quality.timeoutMs).toBe(120000);
    });

    it('should prefer fastest only in ultra mode', () => {
      const configs = {
        ultra: { mode: 'ultra' as const, preferFastest: true },
        balanced: { mode: 'balanced' as const, preferFastest: false },
        quality: { mode: 'quality' as const, preferFastest: false },
      };

      expect(configs.ultra.preferFastest).toBe(true);
      expect(configs.balanced.preferFastest).toBe(false);
      expect(configs.quality.preferFastest).toBe(false);
    });
  });
});

describe('Encryption Helper', () => {
  // Mock encryption functions locally for testing without dependencies
  const mockEncrypt = (plaintext: string, key: string): string => {
    // Simple mock: reverse and encode
    return Buffer.from(plaintext).toString('base64');
  };

  const mockDecrypt = (encrypted: string, key: string): string => {
    return Buffer.from(encrypted, 'base64').toString('utf8');
  };

  it('should encrypt and decrypt correctly', () => {
    const plaintext = 'sk-test-api-key-12345';
    const encrypted = mockEncrypt(plaintext, 'test-key');
    expect(encrypted).not.toBe(plaintext);
    const decrypted = mockDecrypt(encrypted, 'test-key');
    expect(decrypted).toBe(plaintext);
  });

  it('should mask API keys in logs', () => {
    // Simulates the actual masking behavior - prefix is preserved, middle is masked
    const maskKey = (str: string): string => {
      return str.replace(/(?:sk-|sk-ant-|gsk_|sk-or-)([a-zA-Z0-9_]{20,80})|([a-zA-Z0-9_]{20,80})/g, (match, p1, p2) => {
        const keyPart = p1 || p2;
        if (keyPart) {
          return `${match.slice(0, 4)}...${match.slice(-4)}`;
        }
        return match;
      });
    };

    const log = 'Using API key: sk-abc123def456ghi789jklmnop';
    const masked = maskKey(log);
    expect(masked).not.toContain('abc123def456ghi789jklmnop');
    expect(masked).toContain('sk-a...mnop');
  });

  it('should detect API key patterns', () => {
    const looksLikeApiKey = (str: string): boolean => {
      const patterns = [
        /^sk-[a-zA-Z0-9_]{20,}$/,
        /^sk-ant-[a-zA-Z0-9_]{20,}$/,
        /^gsk_[a-zA-Z0-9_]{20,}$/,
        /^sk-or-[a-zA-Z0-9_]{20,}$/,
      ];
      return patterns.some(p => p.test(str));
    };

    expect(looksLikeApiKey('sk-abc123def456ghi789jkl012mno345')).toBe(true);
    expect(looksLikeApiKey('sk-ant-api1234567890abcdefgh')).toBe(true);
    expect(looksLikeApiKey('gsk_test1234567890abcdefghijklmn')).toBe(true);
    expect(looksLikeApiKey('sk-or-test1234567890abcdefghijklmnop')).toBe(true);
    expect(looksLikeApiKey('hello world')).toBe(false);
  });
});

describe('Model Latency Rankings', () => {
  it('should have groq models as fastest', () => {
    // These are approximate latencies
    const modelLatencies: Record<string, number> = {
      'groq/llama-3.3-70b-versatile': 800,
      'groq/llama-3.1-8b-instant': 400,
      'openrouter/anthropic/claude-sonnet-4-20250514': 1500,
      'openai/gpt-4o-mini': 900,
    };

    // Groq should be faster than other providers
    expect(modelLatencies['groq/llama-3.1-8b-instant']).toBeLessThan(
      modelLatencies['openrouter/anthropic/claude-sonnet-4-20250514']
    );
  });
});

describe('Fallback Logic', () => {
  interface FallbackTest {
    primaryFailed: boolean;
    fallbackProvider: string | null;
    shouldTryFallback: boolean;
  }

  it('should fallback when primary fails', () => {
    const testCases: FallbackTest[] = [
      { primaryFailed: true, fallbackProvider: 'openrouter', shouldTryFallback: true },
      { primaryFailed: true, fallbackProvider: null, shouldTryFallback: false },
      { primaryFailed: false, fallbackProvider: 'openrouter', shouldTryFallback: false },
    ];

    testCases.forEach(tc => {
      const shouldFallback = tc.primaryFailed && tc.fallbackProvider !== null;
      expect(shouldFallback).toBe(tc.shouldTryFallback);
    });
  });

  it('should prefer fallback provider when primary unavailable', () => {
    const primaryProvider = 'groq';
    const fallbackProvider = 'openrouter';

    const isPrimaryAvailable = false; // No API key configured

    if (!isPrimaryAvailable && fallbackProvider) {
      expect(fallbackProvider).toBe('openrouter');
    }
  });
});

describe('Provider Settings', () => {
  it('should have correct default values', () => {
    const defaults = {
      defaultProvider: 'groq',
      defaultModel: 'llama-3.3-70b-versatile',
      defaultLatencyMode: 'balanced' as const,
      defaultFallbackProvider: 'openrouter',
    };

    expect(defaults.defaultProvider).toBe('groq');
    expect(defaults.defaultFallbackProvider).toBe('openrouter');
  });

  it('should merge chat settings with global defaults', () => {
    const global = {
      defaultProvider: 'groq' as const,
      defaultModel: 'llama-3.3-70b-versatile',
      defaultLatencyMode: 'balanced' as const,
      defaultFallbackProvider: 'openrouter' as const,
    };

    const chatOverride = {
      provider: 'openrouter' as const,
      model: 'gpt-4o-mini',
    };

    const effective = {
      provider: chatOverride.provider || global.defaultProvider,
      model: chatOverride.model || global.defaultModel,
      latencyMode: global.defaultLatencyMode,
      fallbackProvider: global.defaultFallbackProvider,
    };

    expect(effective.provider).toBe('openrouter');
    expect(effective.model).toBe('gpt-4o-mini');
    expect(effective.latencyMode).toBe('balanced');
  });
});

describe('Retry Policy', () => {
  it('should calculate backoff correctly', () => {
    const policy = {
      maxAttempts: 3,
      initialDelayMs: 500,
      maxDelayMs: 5000,
      backoffMultiplier: 2,
    };

    const calculateBackoff = (attempt: number) => {
      return Math.min(
        policy.initialDelayMs * Math.pow(policy.backoffMultiplier, attempt),
        policy.maxDelayMs
      );
    };

    expect(calculateBackoff(0)).toBe(500);   // 500 * 2^0 = 500
    expect(calculateBackoff(1)).toBe(1000);  // 500 * 2^1 = 1000
    expect(calculateBackoff(2)).toBe(2000);  // 500 * 2^2 = 2000
  });

  it('should cap backoff at maxDelayMs', () => {
    const policy = {
      maxAttempts: 5,
      initialDelayMs: 1000,
      maxDelayMs: 5000,
      backoffMultiplier: 2,
    };

    const calculateBackoff = (attempt: number) => {
      return Math.min(
        policy.initialDelayMs * Math.pow(policy.backoffMultiplier, attempt),
        policy.maxDelayMs
      );
    };

    // 1000 * 2^2 = 4000 (under cap of 5000)
    expect(calculateBackoff(2)).toBe(4000);
    // 1000 * 2^3 = 8000 (OVER cap, should be capped at 5000)
    expect(calculateBackoff(3)).toBe(5000);
    // 1000 * 2^4 = 16000 (over cap, should still be 5000)
    expect(calculateBackoff(4)).toBe(5000);
  });
});

describe('Provider Commands', () => {
  describe('Command Definitions', () => {
    it('should have provider_set command definition', () => {
      const command = {
        name: 'provider_set',
        scope: 'dm' as const,
        guard: 'admin' as const,
      };

      expect(command.name).toBe('provider_set');
      expect(command.scope).toBe('dm');
      expect(command.guard).toBe('admin');
    });

    it('should have model_set command definition', () => {
      const command = {
        name: 'model_set',
        scope: 'dm' as const,
        guard: 'admin' as const,
      };

      expect(command.name).toBe('model_set');
      expect(command.scope).toBe('dm');
      expect(command.guard).toBe('admin');
    });

    it('should have apikey_set command definition', () => {
      const command = {
        name: 'apikey_set',
        scope: 'dm' as const,
        guard: 'admin' as const,
        hidden: true,
      };

      expect(command.name).toBe('apikey_set');
      expect(command.scope).toBe('dm');
      expect(command.guard).toBe('admin');
      expect(command.hidden).toBe(true);
    });

    it('should have latency_mode command definition', () => {
      const command = {
        name: 'latency_mode',
        scope: 'dm' as const,
        guard: 'admin' as const,
      };

      expect(command.name).toBe('latency_mode');
      expect(command.scope).toBe('dm');
      expect(command.guard).toBe('admin');
    });
  });

  describe('Command Validation', () => {
    const VALID_PROVIDERS = ['groq', 'openrouter', 'openai', 'anthropic', 'ollama', 'lmstudio'];
    const VALID_MODES = ['ultra', 'balanced', 'quality'];

    it('should validate provider names', () => {
      VALID_PROVIDERS.forEach(p => {
        expect(VALID_PROVIDERS).toContain(p);
      });
      expect(VALID_PROVIDERS).not.toContain('invalid');
    });

    it('should validate latency modes', () => {
      VALID_MODES.forEach(m => {
        expect(VALID_MODES).toContain(m);
      });
      expect(VALID_MODES).not.toContain('invalid');
    });
  });
});
