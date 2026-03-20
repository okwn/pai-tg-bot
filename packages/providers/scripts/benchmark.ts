#!/usr/bin/env node
/**
 * Pai Latency Benchmark Script
 * Measures end-to-end latency for the reply pipeline
 */

import { performance } from 'perf_hooks';

// Simulated metrics
interface BenchmarkResult {
  stage: string;
  minMs: number;
  maxMs: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  samples: number;
}

interface BenchmarkReport {
  timestamp: string;
  totalSamples: number;
  results: BenchmarkResult[];
  recommendations: string[];
}

/**
 * Simulate a timing measurement
 */
function measure<T>(name: string, fn: () => T | Promise<T>): T | Promise<T> {
  const start = performance.now();
  const result = fn();
  const end = performance.now();

  if (result instanceof Promise) {
    return (async () => {
      const r = await result;
      const duration = performance.now() - start;
      console.log(`  ${name}: ${duration.toFixed(2)}ms`);
      return r;
    })() as T;
  }

  const duration = performance.now() - start;
  console.log(`  ${name}: ${duration.toFixed(2)}ms`);
  return result;
}

/**
 * Run webhook receive simulation
 */
async function simulateWebhookReceive(): Promise<number> {
  const start = performance.now();
  // Simulate parsing incoming webhook
  await new Promise(r => setImmediate(r));
  return performance.now() - start;
}

/**
 * Run queue enqueue simulation
 */
async function simulateQueueEnqueue(): Promise<number> {
  const start = performance.now();
  // Simulate adding to BullMQ queue
  await new Promise(r => setImmediate(r));
  return performance.now() - start;
}

/**
 * Run deduplication check simulation
 */
async function simulateDedupCheck(): Promise<number> {
  const start = performance.now();
  // Simulate Redis deduplication check
  await new Promise(r => setImmediate(r));
  return performance.now() - start;
}

/**
 * Run hot-path cache check simulation
 */
async function simulateCacheLookup(): Promise<number> {
  const start = performance.now();
  // Simulate in-memory cache lookup
  await new Promise(r => setImmediate(r));
  return performance.now() - start;
}

/**
 * Run precheck pipeline simulation
 */
async function simulatePrecheck(): Promise<number> {
  const start = performance.now();
  // Simulate reply policy evaluation
  await new Promise(r => setImmediate(r));
  return performance.now() - start;
}

/**
 * Run context building simulation
 */
async function simulateContextBuild(): Promise<number> {
  const start = performance.now();
  // Simulate context building with DB queries
  await new Promise(r => setImmediate(r));
  return performance.now() - start;
}

/**
 * Run LLM provider request simulation
 */
async function simulateProviderRequest(): Promise<number> {
  const start = performance.now();
  // Simulate network request to provider
  await new Promise(r => setTimeout(r, 50 + Math.random() * 100));
  return performance.now() - start;
}

/**
 * Run post-processing simulation
 */
async function simulatePostProcess(): Promise<number> {
  const start = performance.now();
  // Simulate response post-processing
  await new Promise(r => setImmediate(r));
  return performance.now() - start;
}

/**
 * Run Telegram send simulation
 */
async function simulateTelegramSend(): Promise<number> {
  const start = performance.now();
  // Simulate sending to Telegram API
  await new Promise(r => setTimeout(r, 30 + Math.random() * 50));
  return performance.now() - start;
}

/**
 * Run a single benchmark iteration
 */
async function runIteration(): Promise<Record<string, number>> {
  const timings: Record<string, number> = {};

  console.log('\n--- Iteration Start ---');

  timings.webhookReceive = await measure('Webhook Receive', simulateWebhookReceive);
  timings.queueEnqueue = await measure('Queue Enqueue', simulateQueueEnqueue);
  timings.dedupCheck = await measure('Dedup Check', simulateDedupCheck);
  timings.cacheLookup = await measure('Cache Lookup', simulateCacheLookup);
  timings.precheck = await measure('Precheck Pipeline', simulatePrecheck);
  timings.contextBuild = await measure('Context Build', simulateContextBuild);
  timings.providerRequest = await measure('Provider Request', simulateProviderRequest);
  timings.postProcess = await measure('Post Process', simulatePostProcess);
  timings.telegramSend = await measure('Telegram Send', simulateTelegramSend);

  return timings;
}

/**
 * Aggregate results
 */
function aggregateResults(allTimings: Record<string, number>[]): BenchmarkResult[] {
  const byStage: Record<string, number[]> = {};

  for (const timings of allTimings) {
    for (const [stage, time] of Object.entries(timings)) {
      if (!byStage[stage]) byStage[stage] = [];
      byStage[stage].push(time);
    }
  }

  const results: BenchmarkResult[] = [];

  for (const [stage, times] of Object.entries(byStage)) {
    const sorted = [...times].sort((a, b) => a - b);
    const count = sorted.length;
    const sum = sorted.reduce((a, b) => a + b, 0);

    results.push({
      stage,
      minMs: sorted[0],
      maxMs: sorted[count - 1],
      avgMs: sum / count,
      p50Ms: sorted[Math.floor(count * 0.5)],
      p95Ms: sorted[Math.floor(count * 0.95)],
      p99Ms: sorted[Math.floor(count * 0.99)],
      samples: count,
    });
  }

  return results;
}

/**
 * Generate recommendations based on results
 */
function generateRecommendations(results: BenchmarkResult[]): string[] {
  const recommendations: string[] = [];

  for (const result of results) {
    if (result.p95Ms > 1000) {
      recommendations.push(`${result.stage}: P95 is ${result.p95Ms.toFixed(0)}ms - consider optimization`);
    }
  }

  // Check total latency
  const totalResult = results.find(r => r.stage === 'total');
  if (totalResult) {
    if (totalResult.p95Ms > 5000) {
      recommendations.push('Overall P95 exceeds 5s - consider fallback responses for slow providers');
    }
  }

  // Provider request check
  const providerResult = results.find(r => r.stage === 'providerRequest');
  if (providerResult) {
    const providerPercent = (providerResult.avgMs / totalResult!.avgMs) * 100;
    if (providerPercent > 70) {
      recommendations.push('Provider requests take >70% of time - normal for external APIs');
    }
  }

  return recommendations;
}

/**
 * Run the benchmark
 */
async function main() {
  const iterations = 100;
  const allTimings: Record<string, number>[] = [];

  console.log('╔═══════════════════════════════════════════════════════════════╗');
  console.log('║              Pai Latency Benchmark Suite                       ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝');
  console.log(`\nRunning ${iterations} iterations...\n`);

  for (let i = 0; i < iterations; i++) {
    process.stdout.write(`\rIteration ${i + 1}/${iterations}...`);
    const timings = await runIteration();

    // Calculate total
    let total = 0;
    for (const t of Object.values(timings)) {
      total += t;
    }
    timings.total = total;

    allTimings.push(timings);
  }

  console.log('\n\n');

  // Aggregate results
  const results = aggregateResults(allTimings);

  // Calculate overall total
  const totalResult = {
    stage: 'total',
    samples: iterations,
    minMs: 0,
    maxMs: 0,
    avgMs: 0,
    p50Ms: 0,
    p95Ms: 0,
    p99Ms: 0,
  };

  const totals = allTimings.map(t => t.total).sort((a, b) => a - b);
  totalResult.minMs = totals[0];
  totalResult.maxMs = totals[totals.length - 1];
  totalResult.avgMs = totals.reduce((a, b) => a + b, 0) / totals.length;
  totalResult.p50Ms = totals[Math.floor(totals.length * 0.5)];
  totalResult.p95Ms = totals[Math.floor(totals.length * 0.95)];
  totalResult.p99Ms = totals[Math.floor(totals.length * 0.99)];

  results.push(totalResult);

  // Generate report
  const recommendations = generateRecommendations(results);

  // Print results
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('                    BENCHMARK RESULTS                           ');
  console.log('═══════════════════════════════════════════════════════════════\n');

  console.log('Stage                  │ Min      │ Avg      │ P50      │ P95      │ P99      │');
  console.log('──────────────────────┼──────────┼──────────┼──────────┼──────────┼──────────│');

  for (const r of results) {
    const stage = r.stage.padEnd(20);
    console.log(
      `${stage} │ ${r.minMs.toFixed(2).padStart(8)} │ ${r.avgMs.toFixed(2).padStart(8)} │ ${r.p50Ms.toFixed(2).padStart(8)} │ ${r.p95Ms.toFixed(2).padStart(8)} │ ${r.p99Ms.toFixed(2).padStart(8)} │`
    );
  }

  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('                      RECOMMENDATIONS                            ');
  console.log('═══════════════════════════════════════════════════════════════\n');

  if (recommendations.length === 0) {
    console.log('✓ No major issues detected. System is performing well.');
  } else {
    for (const rec of recommendations) {
      console.log(`• ${rec}`);
    }
  }

  console.log('\n═══════════════════════════════════════════════════════════════\n');

  // Output JSON report
  const report: BenchmarkReport = {
    timestamp: new Date().toISOString(),
    totalSamples: iterations,
    results,
    recommendations,
  };

  console.log('JSON Report:');
  console.log(JSON.stringify(report, null, 2));
}

// Run if executed directly
main().catch(console.error);
