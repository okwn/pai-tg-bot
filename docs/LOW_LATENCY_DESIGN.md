# Pai Low-Latency Design

This document explains the architecture and techniques used to make Pai feel responsive in Telegram despite the inherent latency of external LLM providers.

## Overview

End-to-end latency for an LLM-powered Telegram bot typically includes:
- Webhook delivery from Telegram (50-200ms)
- Queue handoff to background worker (10-50ms)
- Context building with memory retrieval (100-500ms)
- LLM provider inference (1-10 seconds)
- Response posting to Telegram (100-300ms)

Pai's architecture targets perceived responsiveness while the actual LLM call happens asynchronously.

## Non-Blocking Webhook Path

### Design Principle
The Telegram webhook endpoint returns `200 OK` immediately after validating the update and queuing it for processing. This prevents Telegram from retrying due to timeout.

### Implementation

```
Telegram → Webhook → Validate → Queue → 200 OK (immediate)
                                    ↓
                              Background Worker
                                    ↓
                              LLM Processing
                                    ↓
                              Telegram API
```

### Key Techniques

1. **Minimal Work in Webhook Handler**
   - Only validates update structure
   - Checks for duplicates (Redis or in-memory)
   - Adds to BullMQ queue
   - Returns immediately

2. **Update Deduplication**
   - Redis-backed deduplication prevents reprocessing the same update
   - Falls back to in-memory Map if Redis unavailable
   - Uses `update_id` + `chat_id` + `message_id` as key

## Hot-Path Caching

### Cache Layers

1. **Chat Settings Cache**
   - TTL: 30 seconds
   - Max entries: 500
   - Stores: auto-reply enabled, latency mode, provider, model

2. **Persona Cache**
   - TTL: 60 seconds
   - Max entries: 100
   - Stores: current persona config, tone settings

3. **Recent Context Cache**
   - TTL: 2 minutes
   - Max entries: 2000
   - Stores: last 20 messages per chat for deduplication

### Cache Strategy

```typescript
// Fast path: check cache first
const settings = getCachedChatSettings(chatId);
if (settings) {
  // Cache hit - no DB lookup needed
  return settings;
}

// Cache miss - load from DB and cache
const freshSettings = await loadSettingsFromDB(chatId);
setCachedChatSettings(chatId, freshSettings);
return freshSettings;
```

## Concurrency Controls

### Per-Chat Rate Limiting

Each chat has independent limits:
- **Max concurrent responses**: 2
- **Max per minute**: 10
- **Max per hour**: 100
- **Cooldown between responses**: 2 seconds (with exponential backoff)

### Global Concurrency

Maximum 50 concurrent processing slots across all chats to prevent overwhelming the system.

### Implementation

```typescript
// Check before processing
const { allowed, reason, retryAfterMs } = canProcessMessage(chatId);
if (!allowed) {
  // Skip processing, could send a brief acknowledgment
  return { skipped: true, reason };
}
```

## Circuit Breaker Pattern

### States

1. **Closed**: Normal operation, requests go through
2. **Open**: Provider failing, requests fail fast with fallback
3. **Half-Open**: Testing if provider recovered

### Configuration

```typescript
{
  failureThreshold: 5,      // Open after 5 consecutive failures
  successThreshold: 3,      // Close after 3 successes in half-open
  timeoutMs: 30000,        // Stay open for 30 seconds
}
```

### Fallback Responses

When circuit is open, use pre-generated responses:

```typescript
const FALLBACK_RESPONSES = {
  acknowledgment: ["Got it.", "I see.", "Mhm.", "Alright."],
  busy: ["Bit swamped at the moment. Give me a min!"],
  error: ["Something went wrong. Try again in a bit!"],
};
```

## Graceful Degradation

### Degradation Levels

1. **Normal**: Full LLM processing
2. **Degraded**: LLM slow (>10s), use quick fallbacks
3. **Minimal**: Provider down, use shortest responses only

### Automatic Recovery

After 5 minutes without provider issues, degrade back toward normal operation.

## Latency Budget Allocation

Per latency mode:

| Stage | Ultra (10s) | Balanced (30s) | Quality (120s) |
|-------|-------------|-----------------|---------------|
| Precheck | 500ms | 1.5s | 6s |
| Context Build | 1s | 3s | 12s |
| Provider | 7s | 21s | 84s |
| Post-Process | 500ms | 1.5s | 6s |
| Telegram Send | 500ms | 1.5s | 6s |
| Buffer | 500ms | 1.5s | 6s |

## Typing/Chat Actions Strategy

### Option 1: Immediate Send
Send typing indicator immediately, then full response when ready.

### Option 2: Quick First Response
1. Send immediate short acknowledgment
2. Update to fuller response later

### Implementation

```typescript
// Immediate - non-blocking
ctx.api.sendChatAction(chatId, 'typing');

// Or for quick first response:
await ctx.reply("Let me think...");
.then(() => generateFullResponse())
.then(response => ctx.api.editMessageText(response));
```

## Structured Latency Metrics

Each request is traced with a unique `traceId`:

```typescript
const tracker = createRequestTracker(chatId, updateId);

tracker.startStage(STAGE_NAMES.WEBHOOK_RECEIVE);
// ... handle webhook
tracker.endStage(STAGE_NAMES.WEBHOOK_RECEIVE);

tracker.startStage(STAGE_NAMES.PROVIDER_REQUEST);
// ... call LLM
tracker.endStage(STAGE_NAMES.PROVIDER_REQUEST);

const report = tracker.complete(true);
logLatencyReport(report);
```

### Metrics Collected

- `webhook_receive`: Time from Telegram to webhook handler
- `queue_enqueue`: Time to add to BullMQ
- `worker_pickup`: Time from queue add to worker processing
- `dedup_check`: Deduplication lookup time
- `settings_load`: Chat settings loading (with cache hit)
- `context_build`: Memory/event retrieval
- `precheck_pipeline`: Reply policy evaluation
- `provider_request`: LLM API call (includes network)
- `post_process`: Response processing
- `telegram_send`: Sending response to Telegram

### Running Benchmarks

```bash
# Run the benchmark script
pnpm --filter @pai/providers run benchmark

# Or directly
npx tsx packages/providers/scripts/benchmark.ts
```

## Connection Reuse

### HTTP Keep-Alive

The optimized HTTP client uses persistent connections:

```typescript
const client = createOptimizedClient({
  keepAlive: true,
  maxConnections: 50,
  connectTimeout: 10000,
  requestTimeout: 60000,
});
```

### Connection Pooling

- Max 100 sockets per provider
- Max 20 free sockets idle
- 60 second socket timeout

## Redis-Backed Deduplication

### Key Structure

```
dedup:{chat_id}:{message_id}  → TTL 60s
response:{chat_id}:{hash}    → TTL 120s
count:{chat_id}               → TTL 60s (rate limiting)
lock:{resource_id}            → TTL 30s (processing lock)
```

### Fallback to In-Memory

If Redis is unavailable, falls back to in-memory Map with automatic cleanup.

## Performance Monitoring

### Real-Time Metrics

```typescript
// Get current metrics
const metrics = getAggregatedMetrics();

// Example output
[
  { stage: 'webhook_receive', count: 1000, avgMs: 15, p95Ms: 45 },
  { stage: 'provider_request', count: 500, avgMs: 2500, p95Ms: 8000 },
  ...
]
```

### Circuit Breaker Status

```typescript
const stats = getCircuitStats('groq');
// { state: 'closed', failures: 0, successes: 10, lastSuccess: 1699999999 }
```

## Optimization Tips

### For Deployments

1. **Enable Redis**: Required for deduplication across multiple instances
2. **Use BullMQ Pro**: For better throughput if needed
3. **Prewarm Connections**: Call `prewarmConnection()` on startup
4. **Monitor P95/P99**: Set alerts for latency spikes

### For Development

1. Run benchmark: `pnpm --filter @pai/providers run benchmark`
2. Check cache stats: `getAllCacheStats()`
3. View circuit breaker: `getCircuitStats(provider)`
4. Monitor concurrency: `getOverallConcurrencyStats()`

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        Telegram Servers                           │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                     Non-Blocking Webhook                          │
│  • Validate update  • Deduplicate  • Queue  • Return 200 OK      │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                     BullMQ Queue                                  │
│  • Immediate handoff  • Background processing                      │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Precheck Pipeline                               │
│  • Hot-path cache (settings, persona)                           │
│  • Reply policy evaluation                                       │
│  • Concurrency control                                           │
│  • Time budget check                                             │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                    LLM Provider                                  │
│  • Circuit breaker  • Connection pool  • Timeout budget          │
│  • Graceful fallback                                           │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Response Pipeline                              │
│  • Post-process (remove AI phrases)                             │
│  • Length control  • Duplicate suppression                       │
│  • Telegram send                                               │
└─────────────────────────────────────────────────────────────────┘
```

## Key Files

- `packages/core/src/services/performance.service.ts` - Hot-path caching
- `packages/core/src/services/deduplication.service.ts` - Update deduplication
- `packages/core/src/services/latencyMetrics.service.ts` - Metrics instrumentation
- `packages/core/src/services/circuitBreaker.service.ts` - Circuit breaker & fallbacks
- `packages/core/src/services/concurrency.service.ts` - Rate limiting
- `packages/providers/src/optimizedClient.ts` - HTTP client with connection reuse
- `packages/providers/scripts/benchmark.ts` - Latency benchmark script
