# Architecture

This document describes Pai's system architecture and design decisions.

## Overview

Pai is built as a monorepo using pnpm workspaces with the following packages:

- **@pai/config** - Environment validation with Zod
- **@pai/db** - Drizzle ORM, PostgreSQL schemas, migrations
- **@pai/core** - Business logic services
- **@pai/providers** - LLM provider abstraction
- **@pai/jobs** - BullMQ queues and workers
- **@pai/telegram** - Telegram bot implementation
- **@pai/app** - Fastify HTTP server

## Request Flow

```
Telegram → Webhook → Fastify → Validate → Queue → 200 OK (immediate)
                                                  ↓
                                            BullMQ Worker
                                                  ↓
                                            Check Cache
                                                  ↓
                                            Build Context
                                                  ↓
                                            LLM Provider
                                                  ↓
                                            Post-Process
                                                  ↓
                                            Telegram API
```

## Components

### HTTP Server (app)

The Fastify HTTP server handles:
- Telegram webhook endpoint (`POST /webhook/telegram`)
- Health check endpoints (`GET /health`, `/health/live`, `/health/ready`)
- Status endpoints (`GET /status/*`)

The webhook handler:
1. Validates update structure
2. Checks for duplicates (in-memory or Redis)
3. Adds job to BullMQ queue
4. Returns `200 OK` immediately

This non-blocking pattern prevents Telegram from retrying due to timeout.

### Worker (jobs)

The BullMQ worker processes queued messages:

1. **Dequeue** - Picks up job from queue
2. **Cache Check** - Hot-path cache for settings/persona
3. **Context Building** - Loads memories and events from DB
4. **Precheck Pipeline** - Reply policy evaluation, rate limiting
5. **Provider Request** - Calls LLM with timeout budget
6. **Post-Processing** - Removes AI phrases, length control
7. **Telegram Send** - Sends response via Telegram API

### Database (db)

PostgreSQL with pgvector extension stores:
- Groups and settings
- Memories with vector embeddings
- Events
- Messages

### Cache (Redis/in-memory)

Multi-layer caching:
- **Chat Settings Cache** - 30s TTL, 500 max entries
- **Persona Cache** - 60s TTL, 100 max entries
- **Recent Context Cache** - 2min TTL, 2000 max entries

### LLM Providers (providers)

Abstraction layer supporting:
- **Groq** - Free, fast (Llama, Mixtral, Gemma)
- **OpenRouter** - Multiple models via single API
- **OpenAI** - GPT models
- **Anthropic** - Claude models

Features:
- Automatic fallback between providers
- Latency-aware routing
- Circuit breaker pattern
- Encrypted API key storage

## Design Patterns

### Circuit Breaker

Prevents cascading failures when a provider is down:

```
           ┌─────────────┐
           │   CLOSED    │ ← Normal operation
           └──────┬──────┘
                  │ failures >= threshold
                  ▼
           ┌─────────────┐
           │    OPEN     │ ← Fail fast, use fallback
           └──────┬──────┘
                  │ timeout elapsed
                  ▼
           ┌─────────────┐
           │ HALF-OPEN   │ ← Test with single request
           └──────┬──────┘
                  │ successes >= threshold
                  ▼
           ┌─────────────┐
           │   CLOSED    │ ← Back to normal
           └─────────────┘
```

### Hot-Path Cache

LRU cache with TTL for frequently accessed data:
- Cache hits avoid database round-trips
- TTL ensures data freshness
- Size limits prevent memory bloat

### Deduplication

Prevents reprocessing the same update:
- Redis-backed for multi-instance deployments
- Falls back to in-memory Map
- Uses `update_id` + `chat_id` as key

### Rate Limiting

Per-chat limits prevent spam:
- Max 2 concurrent responses
- Max 10 per minute
- Max 100 per hour
- Cooldown between responses

## Security

### API Key Encryption

API keys are encrypted with AES-256-GCM:
- 32-byte key from `ENCRYPTION_KEY` env var
- Random IV per encryption
- Keys never logged in plain text

### Webhook Verification

Telegram webhooks are verified via secret token:
- `X-Telegram-Bot-Api-Secret-Token` header
- Configured via `TELEGRAM_WEBHOOK_SECRET`

## Scalability

### Horizontal Scaling

Multiple app/worker instances can run:
- Redis provides shared state
- BullMQ handles job distribution
- Sticky sessions not required

### Connection Pooling

HTTP keep-alive for LLM providers:
- Max 100 sockets per provider
- Max 20 free idle sockets
- 60-second socket timeout

## Key Files

| File | Purpose |
|------|---------|
| `packages/app/src/webhook.ts` | Webhook handler |
| `packages/jobs/src/worker.ts` | BullMQ worker |
| `packages/core/src/services/` | Business logic |
| `packages/providers/src/router.ts` | LLM routing |
| `packages/core/src/services/circuitBreaker.service.ts` | Circuit breaker |
| `packages/core/src/services/cache.service.ts` | Hot-path cache |
