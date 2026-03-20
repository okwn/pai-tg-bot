# Pai — Telegram Group Assistant Bot

A production-ready, open-source Telegram bot that acts as a smart group assistant. Pai uses LLMs to understand context, remember important details, track events, and respond naturally.

## Features

### 🤖 Smart Responses
- **Multi-Provider Support**: Groq, OpenRouter, OpenAI, Anthropic
- **Persona System**: Choose from 4 personalities (Pai, Sage, Buddy, Analyst)
- **Tone Control**: Warm, Concise, Playful, or Serious
- **Low Latency**: Hot-path caching, circuit breakers, graceful degradation

### 🧠 Memory & Context
- **Persistent Memories**: Remember facts, preferences, and important context
- **Event Tracking**: Extract decisions, deadlines, and meetings automatically
- **Semantic Search**: Find relevant memories using vector embeddings

### ⚡ Performance
- **Non-blocking Webhooks**: Fast Telegram webhook responses
- **Queue Processing**: BullMQ for reliable background job handling
- **Connection Pooling**: HTTP keep-alive and connection reuse
- **Rate Limiting**: Per-chat and global concurrency controls

### 🔒 Production Ready
- **Docker Compose**: One-command deployment
- **Encrypted API Keys**: AES-256-GCM encryption at rest
- **Circuit Breaker**: Graceful fallback when providers fail
- **Health Endpoints**: `/health`, `/health/live`, `/health/ready`
- **Self-Test Diagnostics**: Run `/selftest` to verify configuration

## Quick Start

### Prerequisites
- Node.js 22+
- pnpm 9+
- Docker & Docker Compose (for deployment)
- Telegram Bot Token ([from @BotFather](https://t.me/BotFather))
- At least one LLM provider API key

### Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/pai-tg-bot.git
cd pai-tg-bot

# Install dependencies
pnpm install

# Copy environment template
cp .env.production .env

# Edit .env with your tokens
nano .env

# Build
pnpm build

# Run tests
pnpm test
```

### Docker Deployment

```bash
# Start all services
docker compose up -d

# Check status
docker compose ps

# View logs
docker compose logs -f
```

## Configuration

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `TELEGRAM_BOT_TOKEN` | Yes | Telegram bot token from @BotFather |
| `TELEGRAM_WEBHOOK_URL` | Yes | Public URL for webhooks (e.g., `https://yourdomain.com`) |
| `ENCRYPTION_KEY` | Yes | 64-character hex key for API key encryption |
| `POSTGRES_PASSWORD` | Yes | PostgreSQL password |
| `GROQ_API_KEY` | Recommended | Free, fast provider at console.groq.com |
| `OPENROUTER_API_KEY` | Optional | Access to multiple models at openrouter.ai |
| `OPENAI_API_KEY` | Optional | GPT models |
| `ANTHROPIC_API_KEY` | Optional | Claude models |

### Latency Modes

| Mode | Timeout | Use Case |
|------|---------|----------|
| `ultra` | 10s | Fast responses, lower reasoning |
| `balanced` | 30s | Default, good balance |
| `quality` | 120s | Deep reasoning, slower |

## Commands

### General
| Command | Description |
|---------|-------------|
| `/help` | Show all commands |
| `/ping` | Health check |
| `/about` | Bot info |
| `/status` | Current status |

### Memory & Events
| Command | Description |
|---------|-------------|
| `/memory_add <text>` | Add a memory |
| `/memory_list [scope]` | List memories (global/chat/user) |
| `/memory_search <query>` | Search memories |
| `/memory_delete <id>` | Delete a memory |
| `/events_last [n]` | Show recent events |
| `/events_search <query>` | Search events |
| `/events_resolve <id>` | Mark event resolved |

### Persona & Tone
| Command | Description |
|---------|-------------|
| `/persona_set <pai\|sage\|buddy\|analyst>` | Set bot persona |
| `/tone_set <warm\|concise\|playful\|serious>` | Set response tone |

### Admin (DM only)
| Command | Description |
|---------|-------------|
| `/admin_help [topic]` | Admin command help |
| `/settings` | Show current settings |
| `/diagnostics` | Provider and service status |
| `/healthcheck` | Detailed health report |
| `/selftest` | Run self-test diagnostics |
| `/provider_set <provider>` | Set default LLM provider |
| `/model_set <model>` | Set model for provider |
| `/apikey_set <provider> <key>` | Set encrypted API key |
| `/apikey_delete <provider>` | Remove API key |
| `/latency_mode <mode>` | Set latency mode |
| `/autoreply_on` | Enable auto-reply |
| `/autoreply_off` | Disable auto-reply |

## Personas

| Persona | Description | Best For |
|---------|-------------|----------|
| `pai` | Warm, casual, socially aware | General conversation |
| `sage` | Thoughtful, wise, reflective | Deep discussions |
| `buddy` | Friendly, playful, casual | Fun groups |
| `analyst` | Precise, analytical, thorough | Technical discussions |

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                   Telegram Servers                    │
└─────────────────────────┬───────────────────────────┘
                          │ Webhook
                          ▼
┌─────────────────────────────────────────────────────┐
│              Fastify HTTP Server (app)               │
│  • Validates updates                                 │
│  • Deduplicates                                      │
│  • Queues to BullMQ                                  │
│  • Returns 200 OK immediately                        │
└─────────────────────────┬───────────────────────────┘
                          │ Queue
                          ▼
┌─────────────────────────────────────────────────────┐
│              BullMQ Worker (worker)                  │
│  • Picks up queued jobs                              │
│  • Checks hot-path cache                             │
│  • Builds context (memories, events)                 │
│  • Calls LLM provider                               │
│  • Post-processes response                           │
│  • Sends to Telegram                                 │
└─────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────┐
│              External Services                        │
│  • Groq / OpenRouter / OpenAI / Anthropic            │
│  • PostgreSQL + pgvector                             │
│  • Redis                                             │
└─────────────────────────────────────────────────────┘
```

## Documentation

- [Architecture](docs/architecture.md)
- [Telegram Commands](docs/telegram-commands.md)
- [Provider Routing](docs/provider-routing.md)
- [Memory & Events](docs/memory-and-events.md)
- [Deployment](docs/deployment.md)
- [Operations](docs/operations.md)

## Development

```bash
# Run in development mode
pnpm dev

# Run tests
pnpm test

# Run specific package tests
pnpm test --filter @pai/core

# Build all packages
pnpm build

# Lint
pnpm lint
```

## Project Structure

```
pai-tg-bot/
├── packages/
│   ├── config/          # Environment validation with Zod
│   ├── db/              # Drizzle ORM, schemas, migrations
│   ├── core/            # Business logic services
│   │   └── src/services/
│   │       ├── memory.service.ts
│   │       ├── event.service.ts
│   │       ├── persona.service.ts
│   │       ├── providerSettings.service.ts
│   │       ├── circuitBreaker.service.ts
│   │       ├── concurrency.service.ts
│   │       └── audit.service.ts
│   ├── providers/       # LLM provider abstraction
│   │   └── src/
│   │       ├── router.ts
│   │       ├── groq.provider.ts
│   │       ├── openrouter.provider.ts
│   │       └── encryption.ts
│   ├── jobs/            # BullMQ queues and workers
│   ├── telegram/        # Telegram bot implementation
│   │   └── src/
│   │       ├── commands/
│   │       │   ├── admin/
│   │       │   ├── memory/
│   │       │   └── events/
│   │       ├── handlers/
│   │       └── middleware/
│   └── app/             # Fastify HTTP server
├── deploy/               # Deployment configs (systemd, nginx)
├── scripts/              # Utility scripts
└── docs/                 # Documentation
```

## License

MIT

## Contributing

Contributions welcome! Please read the architecture docs first and ensure tests pass before submitting PRs.
