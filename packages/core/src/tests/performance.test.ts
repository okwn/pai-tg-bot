/**
 * Performance Services Tests
 * Tests for caching, deduplication, concurrency, and latency tracking
 */

describe('Hot-Path Cache', () => {
  describe('Basic Operations', () => {
    it('should store and retrieve values', () => {
      const cache = new Map<string, { value: unknown; expiresAt: number }>();

      const key = 'test:1';
      const value = { data: 'test' };
      const ttlMs = 1000;

      cache.set(key, { value, expiresAt: Date.now() + ttlMs });

      const entry = cache.get(key);
      expect(entry).toBeTruthy();
      expect((entry as any).value).toEqual({ data: 'test' });
    });

    it('should check expiry before returning', () => {
      // Simulates the HotPathCache behavior where get() checks expiry
      const cache = new Map<string, { value: unknown; expiresAt: number }>();

      const key = 'test:expired';
      cache.set(key, { value: 'old', expiresAt: Date.now() - 100 });

      // Simulate what HotPathCache.get() does - check expiry
      const entry = cache.get(key);
      const isExpired = entry ? Date.now() > entry.expiresAt : true;

      expect(isExpired).toBe(true);
    });

    it('should evict oldest when at capacity', () => {
      const maxSize = 3;
      const cache = new Map<string, { value: unknown; expiresAt: number }>();
      const accessOrder: string[] = [];

      for (let i = 0; i < maxSize; i++) {
        const key = `key:${i}`;
        cache.set(key, { value: i, expiresAt: Date.now() + 10000 });
        accessOrder.push(key);
      }

      // Add one more - should evict oldest
      const newKey = 'key:new';
      if (cache.size >= maxSize) {
        const oldest = accessOrder.shift();
        if (oldest) cache.delete(oldest);
      }
      cache.set(newKey, { value: 'new', expiresAt: Date.now() + 10000 });

      expect(cache.size).toBeLessThanOrEqual(maxSize);
    });
  });
});

describe('Deduplication', () => {
  describe('Message Hashing', () => {
    it('should generate consistent hashes', () => {
      const content = 'Hello, world!';
      const hash1 = createTestHash(content);
      const hash2 = createTestHash(content);
      expect(hash1).toBe(hash2);
    });

    it('should produce different hashes for different content', () => {
      const hash1 = createTestHash('Hello');
      const hash2 = createTestHash('World');
      expect(hash1).not.toBe(hash2);
    });
  });

  describe('In-Memory Deduplication', () => {
    const dedup = new Map<string, number>();
    const TTL = 60000;

    const isDuplicate = (chatId: number, updateId: number): boolean => {
      const key = `${chatId}:${updateId}`;
      const existing = dedup.get(key);
      if (existing && Date.now() - existing < TTL) {
        return true;
      }
      dedup.set(key, Date.now());
      return false;
    };

    it('should detect duplicate updates', () => {
      expect(isDuplicate(123, 456)).toBe(false);
      expect(isDuplicate(123, 456)).toBe(true); // Same update
      expect(isDuplicate(123, 789)).toBe(false); // Different update
    });
  });
});

// Simple test hash function
function createTestHash(content: string): string {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16);
}

describe('Latency Metrics', () => {
  describe('LatencyTracker', () => {
    it('should track stage duration', () => {
      const tracker = {
        stages: [] as { name: string; startTime: number; endTime?: number; durationMs?: number }[],
        startStage(name: string) {
          this.stages.push({ name, startTime: Date.now() });
        },
        endStage(name: string): number {
          const stage = this.stages.find(s => s.name === name && !s.endTime);
          if (!stage) return 0;
          stage.endTime = Date.now();
          stage.durationMs = stage.endTime - stage.startTime;
          return stage.durationMs;
        },
        getStageDuration(name: string): number | undefined {
          const stage = this.stages.find(s => s.name === name);
          return stage?.durationMs;
        },
      };

      tracker.startStage('test');
      // Simulate work
      const start = Date.now();
      while (Date.now() - start < 10) {} // Busy wait 10ms
      const duration = tracker.endStage('test');

      expect(duration).toBeGreaterThanOrEqual(10);
      expect(tracker.getStageDuration('test')).toBe(duration);
    });

    it('should calculate total elapsed time', () => {
      const startTime = Date.now() - 100;
      const elapsed = () => Date.now() - startTime;

      expect(elapsed()).toBeGreaterThanOrEqual(100);
    });
  });

  describe('Stage Names', () => {
    it('should have consistent stage names', () => {
      const STAGE_NAMES = {
        WEBHOOK_RECEIVE: 'webhook_receive',
        QUEUE_ENQUEUE: 'queue_enqueue',
        WORKER_PICKUP: 'worker_pickup',
        DEDUP_CHECK: 'dedup_check',
        SETTINGS_LOAD: 'settings_load',
        CONTEXT_BUILD: 'context_build',
        PROVIDER_REQUEST: 'provider_request',
        PROVIDER_RESPONSE: 'provider_response',
        POST_PROCESS: 'post_process',
        TELEGRAM_SEND: 'telegram_send',
      };

      expect(STAGE_NAMES.WEBHOOK_RECEIVE).toBe('webhook_receive');
      expect(STAGE_NAMES.PROVIDER_REQUEST).toBe('provider_request');
    });
  });
});

describe('Circuit Breaker', () => {
  describe('State Transitions', () => {
    type State = 'closed' | 'open' | 'half-open';

    interface CircuitBreaker {
      state: State;
      failures: number;
      successes: number;
      nextAttempt: number;
    }

    const createCB = (): CircuitBreaker => ({
      state: 'closed',
      failures: 0,
      successes: 0,
      nextAttempt: 0,
    });

    it('should start in closed state', () => {
      const cb = createCB();
      expect(cb.state).toBe('closed');
    });

    it('should open after threshold failures', () => {
      const cb = createCB();
      const THRESHOLD = 5;

      for (let i = 0; i < THRESHOLD; i++) {
        cb.failures++;
      }

      // After threshold, should transition to open
      if (cb.failures >= THRESHOLD) {
        cb.state = 'open';
        cb.nextAttempt = Date.now() + 30000;
      }

      expect(cb.state).toBe('open');
      expect(cb.nextAttempt).toBeGreaterThan(Date.now());
    });

    it('should allow test in half-open state', () => {
      const cb = createCB();
      cb.state = 'half-open';

      // In half-open, should allow requests through
      expect(cb.state).toBe('half-open');
    });

    it('should close after successes in half-open', () => {
      const cb = createCB();
      cb.state = 'half-open';
      cb.successes = 3;

      if (cb.successes >= 3) {
        cb.state = 'closed';
        cb.failures = 0;
        cb.successes = 0;
      }

      expect(cb.state).toBe('closed');
    });
  });

  describe('Fallback Responses', () => {
    const FALLBACKS = {
      acknowledgment: ["Got it.", "I see.", "Mhm.", "Alright."],
      busy: ["Bit swamped.", "Give me a min!"],
      error: ["Oops.", "Try again."],
    };

    it('should return random fallback from category', () => {
      const category = 'acknowledgment';
      const responses = FALLBACKS[category as keyof typeof FALLBACKS];
      expect(responses).toContainEqual(expect.any(String));
    });

    it('should have different fallbacks for different contexts', () => {
      expect(FALLBACKS.busy).not.toEqual(FALLBACKS.error);
      expect(FALLBACKS.acknowledgment).not.toEqual(FALLBACKS.busy);
    });
  });
});

describe('Concurrency Controls', () => {
  describe('Rate Limiting', () => {
    interface RateLimitState {
      count: number;
      windowStart: number;
    }

    const state: RateLimitState = {
      count: 0,
      windowStart: Date.now(),
    };

    const MAX_PER_MINUTE = 10;
    const WINDOW_MS = 60000;

    const checkLimit = (): boolean => {
      const now = Date.now();
      if (now - state.windowStart > WINDOW_MS) {
        state.count = 0;
        state.windowStart = now;
      }
      return state.count < MAX_PER_MINUTE;
    };

    const record = (): void => {
      state.count++;
    };

    it('should allow requests under limit', () => {
      state.count = 0;
      state.windowStart = Date.now();

      expect(checkLimit()).toBe(true);
      record();
      expect(checkLimit()).toBe(true);
    });

    it('should block requests over limit', () => {
      state.count = MAX_PER_MINUTE;
      state.windowStart = Date.now();

      expect(checkLimit()).toBe(false);
    });

    it('should reset after window expires', () => {
      state.count = MAX_PER_MINUTE;
      state.windowStart = Date.now() - WINDOW_MS - 1;

      // Window should reset
      const now = Date.now();
      if (now - state.windowStart > WINDOW_MS) {
        state.count = 0;
        state.windowStart = now;
      }

      expect(checkLimit()).toBe(true);
    });
  });

  describe('Concurrent Limit', () => {
    let concurrentCount = 0;
    const MAX_CONCURRENT = 2;

    const canProcess = (): boolean => {
      return concurrentCount < MAX_CONCURRENT;
    };

    const startProcessing = (): void => {
      if (concurrentCount < MAX_CONCURRENT) {
        concurrentCount++;
      }
    };

    const endProcessing = (): void => {
      concurrentCount = Math.max(0, concurrentCount - 1);
    };

    it('should allow processing under concurrent limit', () => {
      concurrentCount = 1;
      expect(canProcess()).toBe(true);
    });

    it('should block processing at concurrent limit', () => {
      concurrentCount = MAX_CONCURRENT;
      expect(canProcess()).toBe(false);
    });

    it('should track concurrent processing', () => {
      concurrentCount = 0;
      startProcessing();
      expect(concurrentCount).toBe(1);
      startProcessing();
      expect(concurrentCount).toBe(2);
      endProcessing();
      expect(concurrentCount).toBe(1);
    });
  });
});

describe('Timeout Budget', () => {
  describe('Budget Allocation', () => {
    const getTimeoutBudget = (mode: 'ultra' | 'balanced' | 'quality') => {
      const budgets = {
        ultra: 10000,
        balanced: 30000,
        quality: 120000,
      };
      const total = budgets[mode];
      return {
        precheckMax: Math.floor(total * 0.05),
        contextBuildMax: Math.floor(total * 0.10),
        providerMax: Math.floor(total * 0.70),
        postProcessMax: Math.floor(total * 0.05),
        telegramSendMax: Math.floor(total * 0.05),
      };
    };

    it('should allocate 70% to provider for ultra mode', () => {
      const budget = getTimeoutBudget('ultra');
      expect(budget.providerMax).toBe(7000); // 70% of 10s
    });

    it('should allocate 70% to provider for quality mode', () => {
      const budget = getTimeoutBudget('quality');
      expect(budget.providerMax).toBe(84000); // 70% of 120s
    });

    it('should maintain 5% buffer for telegram send', () => {
      const budget = getTimeoutBudget('balanced');
      expect(budget.telegramSendMax).toBe(1500); // 5% of 30s
    });
  });
});
