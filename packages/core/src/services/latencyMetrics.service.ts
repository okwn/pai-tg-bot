/**
 * Latency Metrics Service
 * Structured timing instrumentation for performance monitoring
 */

export interface LatencyStage {
  name: string;
  startTime: number;
  endTime?: number;
  durationMs?: number;
  metadata?: Record<string, unknown>;
}

export interface LatencyReport {
  traceId: string;
  stages: LatencyStage[];
  totalMs: number;
  chatId?: number;
  updateId?: number;
  success: boolean;
  error?: string;
}

export interface AggregatedMetrics {
  stage: string;
  count: number;
  minMs: number;
  maxMs: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
}

/**
 * Latency Tracker - measures time between stages
 */
export class LatencyTracker {
  private stages: LatencyStage[] = [];
  private traceId: string;
  private chatId?: number;
  private updateId?: number;
  private startTime: number;

  constructor(chatId?: number, updateId?: number) {
    this.traceId = generateTraceId();
    this.chatId = chatId;
    this.updateId = updateId;
    this.startTime = Date.now();
  }

  /**
   * Start a new stage
   */
  startStage(name: string, metadata?: Record<string, unknown>): void {
    this.stages.push({
      name,
      startTime: Date.now(),
      metadata,
    });
  }

  /**
   * End the current (or specified) stage
   */
  endStage(name: string): number {
    const stage = this.stages.find(s => s.name === name && !s.endTime);
    if (!stage) {
      // Find last unended stage
      const lastUnended = [...this.stages].reverse().find(s => !s.endTime);
      if (lastUnended) {
        lastUnended.endTime = Date.now();
        lastUnended.durationMs = lastUnended.endTime - lastUnended.startTime;
        return lastUnended.durationMs;
      }
      return 0;
    }

    stage.endTime = Date.now();
    stage.durationMs = stage.endTime - stage.startTime;
    return stage.durationMs;
  }

  /**
   * Get duration of a specific stage
   */
  getStageDuration(name: string): number | undefined {
    const stage = this.stages.find(s => s.name === name);
    return stage?.durationMs;
  }

  /**
   * Complete the tracker and generate report
   */
  complete(success: boolean = true, error?: string): LatencyReport {
    // End any remaining open stages
    for (const stage of this.stages) {
      if (!stage.endTime) {
        stage.endTime = Date.now();
        stage.durationMs = stage.endTime - stage.startTime;
      }
    }

    return {
      traceId: this.traceId,
      stages: [...this.stages],
      totalMs: Date.now() - this.startTime,
      chatId: this.chatId,
      updateId: this.updateId,
      success,
      error,
    };
  }

  /**
   * Get time elapsed since start
   */
  elapsed(): number {
    return Date.now() - this.startTime;
  }

  /**
   * Check if we've exceeded a time budget
   */
  exceedsBudget(budgetMs: number): boolean {
    return this.elapsed() > budgetMs;
  }

  getTraceId(): string {
    return this.traceId;
  }
}

/**
 * Generate a unique trace ID
 */
function generateTraceId(): string {
  return `tr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Metrics aggregator for collecting statistics
 */
class MetricsAggregator {
  private metrics: Map<string, number[]> = new Map();

  /**
   * Record a timing
   */
  record(stage: string, durationMs: number): void {
    const existing = this.metrics.get(stage) || [];
    existing.push(durationMs);
    // Keep last 1000 entries
    if (existing.length > 1000) {
      existing.shift();
    }
    this.metrics.set(stage, existing);
  }

  /**
   * Get aggregated metrics for a stage
   */
  getAggregated(stage: string): AggregatedMetrics | null {
    const timings = this.metrics.get(stage);
    if (!timings || timings.length === 0) return null;

    const sorted = [...timings].sort((a, b) => a - b);
    const count = sorted.length;
    const sum = sorted.reduce((a, b) => a + b, 0);

    return {
      stage,
      count,
      minMs: sorted[0],
      maxMs: sorted[count - 1],
      avgMs: Math.round(sum / count),
      p50Ms: sorted[Math.floor(count * 0.5)],
      p95Ms: sorted[Math.floor(count * 0.95)],
      p99Ms: sorted[Math.floor(count * 0.99)],
    };
  }

  /**
   * Get all aggregated metrics
   */
  getAllAggregated(): AggregatedMetrics[] {
    const results: AggregatedMetrics[] = [];
    for (const stage of this.metrics.keys()) {
      const agg = this.getAggregated(stage);
      if (agg) results.push(agg);
    }
    return results;
  }

  /**
   * Clear all metrics
   */
  clear(): void {
    this.metrics.clear();
  }
}

// Singleton aggregator
const aggregator = new MetricsAggregator();

/**
 * Record a timing to the aggregator
 */
export function recordTiming(stage: string, durationMs: number): void {
  aggregator.record(stage, durationMs);
}

/**
 * Get aggregated metrics
 */
export function getAggregatedMetrics(): AggregatedMetrics[] {
  return aggregator.getAllAggregated();
}

/**
 * Get metrics for a specific stage
 */
export function getMetricsForStage(stage: string): AggregatedMetrics | null {
  return aggregator.getAggregated(stage);
}

// Standard stage names for consistency
export const STAGE_NAMES = {
  WEBHOOK_RECEIVE: 'webhook_receive',
  QUEUE_ENQUEUE: 'queue_enqueue',
  WORKER_PICKUP: 'worker_pickup',
  DEDUP_CHECK: 'dedup_check',
  SETTINGS_LOAD: 'settings_load',
  CONTEXT_BUILD: 'context_build',
  PRECHECK_PIPELINE: 'precheck_pipeline',
  PROVIDER_REQUEST: 'provider_request',
  PROVIDER_RESPONSE: 'provider_response',
  POST_PROCESS: 'post_process',
  TELEGRAM_SEND: 'telegram_send',
} as const;

/**
 * Create a pre-configured tracker for a request pipeline
 */
export function createRequestTracker(chatId: number, updateId: number): LatencyTracker {
  const tracker = new LatencyTracker(chatId, updateId);
  tracker.startStage(STAGE_NAMES.WEBHOOK_RECEIVE);
  return tracker;
}

/**
 * Format latency for display
 */
export function formatLatency(ms: number): string {
  if (ms < 1) return '<1ms';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

/**
 * Log a latency report (structured)
 */
export function logLatencyReport(report: LatencyReport): void {
  const stageSummary = report.stages
    .map(s => `${s.name}: ${s.durationMs ? formatLatency(s.durationMs) : '?'}`)
    .join(' | ');

  console.log(
    JSON.stringify({
      type: 'latency_report',
      traceId: report.traceId,
      chatId: report.chatId,
      success: report.success,
      total: formatLatency(report.totalMs),
      stages: stageSummary,
      error: report.error,
    })
  );
}
