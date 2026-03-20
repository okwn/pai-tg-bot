/**
 * Circuit Breaker and Graceful Degradation Service
 * Handles provider failures with circuit breaker pattern and fallback responses
 */

import type { LatencyMode } from '@pai/providers';
import { LATENCY_CONFIGS } from '@pai/providers';

export type CircuitState = 'closed' | 'open' | 'half-open';

export interface CircuitBreakerConfig {
  failureThreshold: number;      // Failures before opening circuit
  successThreshold: number;      // Successes in half-open before closing
  timeoutMs: number;             // How long to stay open
  monitoringWindowMs: number;    // Window for counting failures
}

export interface CircuitBreakerStats {
  state: CircuitState;
  failures: number;
  successes: number;
  lastFailure?: number;
  lastSuccess?: number;
  nextAttempt?: number;
}

interface CircuitBreaker {
  config: CircuitBreakerConfig;
  state: CircuitState;
  failures: number;
  successes: number;
  lastFailure: number;
  lastSuccess: number;
  nextAttempt: number;
}

/**
 * Fallback response templates
 * Short, pre-generated responses for when providers are unavailable
 */
export const FALLBACK_RESPONSES: Record<string, string[]> = {
  // General acknowledgments
  acknowledgment: [
    "Got it.",
    "I see.",
    "Mhm.",
    "Alright.",
    "Sure thing.",
    "Okay.",
    "Understood.",
    "Makes sense.",
  ],

  // Brief helpful responses
  brief_help: [
    "Happy to help!",
    "Let me know if you need more info.",
    "Is there anything else?",
    "Feel free to ask!",
  ],

  // Time-based responses
  thinking: [
    "Let me think about that...",
    "That's an interesting question...",
    "I need a moment to process that...",
  ],

  // Deferral responses (when too busy)
  busy: [
    "Got a few things happening right now. Will get back to you shortly!",
    "Bit swamped at the moment. Give me a min!",
    "In the middle of something - will follow up soon!",
  ],

  // Error acknowledgment
  error: [
    "Something went wrong on my end. Give me a moment!",
    "Oops, hit a snag. Try again in a bit!",
    "I'm having a little trouble. Please try again!",
  ],

  // Quick facts (for factual questions)
  quick_fact: [
    "Based on what I know...",
    "From what I recall...",
    "If I remember correctly...",
  ],
};

/**
 * Provider circuit breakers
 */
const circuitBreakers: Map<string, CircuitBreaker> = new Map();

/**
 * Default circuit breaker config
 */
const DEFAULT_CONFIG: CircuitBreakerConfig = {
  failureThreshold: 5,
  successThreshold: 3,
  timeoutMs: 30000,
  monitoringWindowMs: 60000,
};

/**
 * Get or create circuit breaker for a provider
 */
export function getCircuitBreaker(provider: string, config?: Partial<CircuitBreakerConfig>): CircuitBreaker {
  let cb = circuitBreakers.get(provider);
  if (!cb) {
    cb = {
      config: { ...DEFAULT_CONFIG, ...config },
      state: 'closed',
      failures: 0,
      successes: 0,
      lastFailure: 0,
      lastSuccess: 0,
      nextAttempt: 0,
    };
    circuitBreakers.set(provider, cb);
  }
  return cb;
}

/**
 * Check if a provider is available (circuit is closed or half-open)
 */
export function isProviderAvailable(provider: string): boolean {
  const cb = getCircuitBreaker(provider);

  if (cb.state === 'closed') return true;

  if (cb.state === 'open') {
    // Check if timeout has passed
    if (Date.now() >= cb.nextAttempt) {
      cb.state = 'half-open';
      return true;
    }
    return false;
  }

  // half-open - allow request
  return true;
}

/**
 * Record a successful provider call
 */
export function recordSuccess(provider: string): void {
  const cb = getCircuitBreaker(provider);
  cb.successes++;
  cb.lastSuccess = Date.now();

  if (cb.state === 'half-open') {
    if (cb.successes >= cb.config.successThreshold) {
      // Close the circuit
      cb.state = 'closed';
      cb.failures = 0;
      cb.successes = 0;
    }
  }
}

/**
 * Record a failed provider call
 */
export function recordFailure(provider: string): void {
  const cb = getCircuitBreaker(provider);
  cb.failures++;
  cb.lastFailure = Date.now();

  if (cb.state === 'closed') {
    if (cb.failures >= cb.config.failureThreshold) {
      // Open the circuit
      cb.state = 'open';
      cb.nextAttempt = Date.now() + cb.config.timeoutMs;
    }
  } else if (cb.state === 'half-open') {
    // Immediately open
    cb.state = 'open';
    cb.nextAttempt = Date.now() + cb.config.timeoutMs;
    cb.successes = 0;
  }
}

/**
 * Get circuit breaker stats for a provider
 */
export function getCircuitStats(provider: string): CircuitBreakerStats | null {
  const cb = circuitBreakers.get(provider);
  if (!cb) return null;

  return {
    state: cb.state,
    failures: cb.failures,
    successes: cb.successes,
    lastFailure: cb.lastFailure || undefined,
    lastSuccess: cb.lastSuccess || undefined,
    nextAttempt: cb.state === 'open' ? cb.nextAttempt : undefined,
  };
}

/**
 * Reset a circuit breaker
 */
export function resetCircuit(provider: string): void {
  const cb = getCircuitBreaker(provider);
  cb.state = 'closed';
  cb.failures = 0;
  cb.successes = 0;
  cb.lastFailure = 0;
  cb.lastSuccess = 0;
  cb.nextAttempt = 0;
}

/**
 * Get a random fallback response
 */
export function getFallbackResponse(
  category: keyof typeof FALLBACK_RESPONSES = 'acknowledgment'
): string {
  const responses = FALLBACK_RESPONSES[category];
  return responses[Math.floor(Math.random() * responses.length)];
}

/**
 * Get timeout budget for a latency mode
 */
export function getTimeoutBudget(mode: LatencyMode): {
  totalBudget: number;
  precheckMax: number;
  contextBuildMax: number;
  providerMax: number;
  postProcessMax: number;
  telegramSendMax: number;
} {
  const configs = LATENCY_CONFIGS[mode];
  const totalBudget = configs.timeoutMs;

  // Budget allocation percentages
  const precheckMax = Math.floor(totalBudget * 0.05);      // 5%
  const contextBuildMax = Math.floor(totalBudget * 0.10);  // 10%
  const providerMax = Math.floor(totalBudget * 0.70);      // 70%
  const postProcessMax = Math.floor(totalBudget * 0.05);  // 5%
  const telegramSendMax = Math.floor(totalBudget * 0.05); // 5%
  // Remaining 5% buffer

  return {
    totalBudget,
    precheckMax,
    contextBuildMax,
    providerMax,
    postProcessMax,
    telegramSendMax,
  };
}

/**
 * Check if within time budget
 */
export function withinTimeBudget(startTime: number, maxMs: number): boolean {
  return (Date.now() - startTime) < maxMs;
}

/**
 * Get elapsed time since start
 */
export function getElapsedMs(startTime: number): number {
  return Date.now() - startTime;
}

/**
 * Graceful degradation manager
 */
class GracefulDegradationManager {
  private degradationLevel: 'normal' | 'degraded' | 'minimal' = 'normal';
  private lastProviderIssue: number = 0;

  /**
   * Set degradation level based on conditions
   */
  setDegradationLevel(level: 'normal' | 'degraded' | 'minimal'): void {
    this.degradationLevel = level;
  }

  /**
   * Get current degradation level
   */
  getDegradationLevel(): 'normal' | 'degraded' | 'minimal' {
    return this.degradationLevel;
  }

  /**
   * Check if should use fallback based on degradation level
   */
  shouldUseFallback(): boolean {
    return this.degradationLevel !== 'normal';
  }

  /**
   * Get appropriate fallback category
   */
  getFallbackCategory(): keyof typeof FALLBACK_RESPONSES {
    switch (this.degradationLevel) {
      case 'minimal':
        return 'error';
      case 'degraded':
        return 'busy';
      default:
        return 'acknowledgment';
    }
  }

  /**
   * Record that provider had an issue
   */
  recordProviderIssue(): void {
    this.lastProviderIssue = Date.now();

    // Escalate degradation
    if (this.degradationLevel === 'normal') {
      this.degradationLevel = 'degraded';
    } else if (this.degradationLevel === 'degraded') {
      this.degradationLevel = 'minimal';
    }
  }

  /**
   * Check if should recover to higher degradation level
   */
  checkRecovery(): void {
    const timeSinceIssue = Date.now() - this.lastProviderIssue;

    // After 5 minutes with no issues, start recovery
    if (timeSinceIssue > 5 * 60 * 1000) {
      if (this.degradationLevel === 'minimal' && timeSinceIssue > 10 * 60 * 1000) {
        this.degradationLevel = 'normal';
      } else if (this.degradationLevel === 'degraded' && timeSinceIssue > 5 * 60 * 1000) {
        this.degradationLevel = 'normal';
      }
    }
  }
}

// Singleton
const degradationManager = new GracefulDegradationManager();

export function getDegradationManager(): GracefulDegradationManager {
  return degradationManager;
}

/**
 * Generate a fallback response appropriate for the current situation
 */
export function generateAppropriateFallback(
  context: 'normal' | 'provider_slow' | 'provider_down' | 'too_busy'
): string {
  switch (context) {
    case 'provider_slow':
      return getFallbackResponse('thinking');
    case 'provider_down':
      return getFallbackResponse('error');
    case 'too_busy':
      return getFallbackResponse('busy');
    default:
      return getFallbackResponse('acknowledgment');
  }
}
