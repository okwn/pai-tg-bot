# Deployment

Guide for deploying Pai to production.

## Prerequisites

- Ubuntu 22.04 LTS (recommended)
- Docker & Docker Compose
- Domain name (for Telegram webhooks)
- TLS certificate (Let's Encrypt recommended)

## Quick Deployment

### 1. Clone and Configure

```bash
git clone https://github.com/yourusername/pai-tg-bot.git
cd pai-tg-bot

# Copy production environment
cp .env.production .env

# Edit with your values
nano .env
```

### 2. Configure Environment

Required variables in `.env`:

```env
TELEGRAM_BOT_TOKEN=your_token
TELEGRAM_WEBHOOK_URL=https://yourdomain.com
ENCRYPTION_KEY=$(openssl rand -hex 32)
POSTGRES_PASSWORD=your_secure_password
GROQ_API_KEY=your_groq_key
```

### 3. Start Services

```bash
# Start all services
docker compose up -d

# Check status
docker compose ps

# View logs
docker compose logs -f
```

## Architecture

```
┌──────────────────────────────────────┐
│           Load Balancer               │
│         (Caddy / Nginx)               │
└──────────────┬───────────────────────┘
               │ :443
               ▼
┌──────────────────────────────────────┐
│         Docker Network                │
│  ┌─────────┐  ┌─────────┐            │
│  │  app   │  │ worker  │            │
│  │ :3000  │  │         │            │
│  └────┬────┘  └────┬────┘            │
│       │            │                  │
│  ┌────┴────────────┴────┐            │
│  │                       │            │
│  ▼                       ▼            │
│ ┌──────┐          ┌──────────┐       │
│ │postgres│         │  redis   │       │
│ └──────┘          └──────────┘       │
└──────────────────────────────────────┘
```

## Services

### App Service

Fastify HTTP server handling:
- Telegram webhooks
- Health endpoints
- Status endpoints

### Worker Service

BullMQ worker handling:
- LLM request processing
- Memory embedding jobs
- Event extraction jobs

### Postgres

PostgreSQL with pgvector for:
- Chat settings
- Memories (with embeddings)
- Events
- Audit logs

### Redis

Redis for:
- BullMQ job queue
- Hot-path cache
- Rate limiting
- Session storage

## Reverse Proxy

### Caddy (Recommended)

Caddy handles TLS automatically:

```bash
# Install Caddy
sudo apt install -y caddy

# Configure
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile  # Update yourdomain.com

# Reload
sudo systemctl reload caddy
```

### Nginx

Manual TLS configuration:

```bash
# Install
sudo apt install -y nginx certbot

# Get TLS certificate
sudo certbot --nginx -d yourdomain.com

# Copy config
sudo cp deploy/nginx.conf /etc/nginx/sites-available/pai
sudo ln -s /etc/nginx/sites-available/pai /etc/nginx/sites-enabled/

# Test and reload
sudo nginx -t
sudo systemctl reload nginx
```

## Telegram Webhook Setup

### 1. Configure Webhook URL

In your `.env`:
```env
TELEGRAM_WEBHOOK_URL=https://yourdomain.com
TELEGRAM_WEBHOOK_SECRET=your_random_secret
```

### 2. Run Webhook Setup Script

```bash
./scripts/webhook-setup.sh
```

### 3. Verify

```bash
curl https://api.telegram.org/bot<TOKEN>/getWebhookInfo
```

## Systemd Services (Alternative to Docker)

For systems without Docker, use systemd:

```bash
# Install services
sudo cp deploy/pai-app.service /etc/systemd/system/
sudo cp deploy/pai-worker.service /etc/systemd/system/

# Reload and start
sudo systemctl daemon-reload
sudo systemctl enable pai-app pai-worker
sudo systemctl start pai-app pai-worker
```

## Backup Configuration

### Automated Backups

Backups run daily via systemd timer:

```bash
# Check timer status
sudo systemctl status pai-backup.timer

# View backup logs
sudo journalctl -u pai-backup.service
```

### Manual Backup

```bash
docker compose run --rm backup
```

Backups are stored in `./backups/` with format `pai_backup_YYYYMMDD_HHMMSS.sql.gz`

## Security Checklist

- [ ] `TELEGRAM_BOT_TOKEN` set
- [ ] `ENCRYPTION_KEY` set (64 hex chars)
- [ ] `POSTGRES_PASSWORD` strong and unique
- [ ] `TELEGRAM_WEBHOOK_SECRET` configured
- [ ] TLS enabled on reverse proxy
- [ ] Firewall configured (80, 443, 22 only)
- [ ] Regular backups enabled

## Environment Variables Reference

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `TELEGRAM_BOT_TOKEN` | Yes | - | Bot token from @BotFather |
| `TELEGRAM_WEBHOOK_URL` | Yes | - | Public webhook URL |
| `TELEGRAM_WEBHOOK_SECRET` | No | random | Webhook verification |
| `ENCRYPTION_KEY` | Yes | - | 64 hex chars for encryption |
| `POSTGRES_PASSWORD` | Yes | - | Database password |
| `POSTGRES_USER` | No | pai | Database user |
| `POSTGRES_DB` | No | pai | Database name |
| `REDIS_HOST` | No | redis | Redis hostname |
| `REDIS_PORT` | No | 6379 | Redis port |
| `GROQ_API_KEY` | Recommended | - | Groq API key |
| `OPENROUTER_API_KEY` | Optional | - | OpenRouter API key |
| `OPENAI_API_KEY` | Optional | - | OpenAI API key |
| `ANTHROPIC_API_KEY` | Optional | - | Anthropic API key |
| `LLM_PROVIDER` | No | groq | Default provider |
| `LATENCY_MODE` | No | balanced | Latency mode |
| `BOT_NAME` | No | Pai | Bot display name |

## Troubleshooting

### App won't start
```bash
# Check logs
docker compose logs app

# Validate environment
./scripts/validate-env.sh
```

### Worker not processing jobs
```bash
# Check worker logs
docker compose logs worker

# Check queue
docker compose exec redis redis-cli LLEN pai-queue
```

### Webhook not working
```bash
# Verify webhook
curl https://api.telegram.org/bot<TOKEN>/getWebhookInfo

# Check firewall
sudo ufw status
```
