# Pai Operations Guide

This guide covers operational procedures for running Pai in production.

## Table of Contents

1. [Initial Server Setup](#initial-server-setup)
2. [Deployment](#deployment)
3. [Telegram Webhook Setup](#telegram-webhook-setup)
4. [Rolling Restart](#rolling-restart)
5. [Logs and Monitoring](#logs-and-monitoring)
6. [Backup and Restore](#backup-and-restore)
7. [Incident Checklist](#incident-checklist)

## Initial Server Setup

### Requirements

- Ubuntu 22.04 LTS (recommended) or similar
- 2GB RAM minimum (4GB recommended)
- 20GB disk space
- Domain name pointed to server (for TLS)

### Step 1: Install Prerequisites

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Docker
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER

# Install Docker Compose
sudo apt install -y docker-compose

# Install Caddy (for reverse proxy with TLS)
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list > /dev/null
sudo apt update && sudo apt install -y caddy
```

### Step 2: Create Deployment Directory

```bash
sudo mkdir -p /opt/pai
sudo chown $USER:$USER /opt/pai
cd /opt/pai
```

### Step 3: Copy Application Files

```bash
# Clone or copy your Pai repository to /opt/pai
# Then copy deployment files
cp deploy/* /opt/pai/
cp .env.production /opt/pai/.env
```

### Step 4: Configure Environment

```bash
cd /opt/pai
nano .env  # Edit with your actual values
chmod 600 .env  # Secure the env file
```

### Step 5: Validate Configuration

```bash
./scripts/validate-env.sh
```

## Deployment

### Using Docker Compose (Manual)

```bash
# Pull latest images and start
cd /opt/pai
docker compose pull
docker compose up -d

# Check status
docker compose ps

# View logs
docker compose logs -f
```

### Using Systemd (Recommended for 24/7)

```bash
# Install systemd services
sudo cp pai-app.service /etc/systemd/system/
sudo cp pai-worker.service /etc/systemd/system/
sudo cp pai-backup.service /etc/systemd/system/
sudo cp pai-backup.timer /etc/systemd/system/

# Reload systemd
sudo systemctl daemon-reload

# Enable and start services
sudo systemctl enable pai-app.service
sudo systemctl enable pai-worker.service
sudo systemctl enable pai-backup.timer

sudo systemctl start pai-app.service
sudo systemctl start pai-worker.service
sudo systemctl start pai-backup.timer

# Check status
sudo systemctl status pai-app.service
sudo systemctl status pai-worker.service
```

## Telegram Webhook Setup

### Step 1: Configure Webhook URL

Edit your `.env` file:

```bash
TELEGRAM_WEBHOOK_URL=https://yourdomain.com
TELEGRAM_WEBHOOK_SECRET=your_random_secret_token
```

### Step 2: Run Webhook Setup

```bash
cd /opt/pai
./scripts/webhook-setup.sh
```

### Step 3: Verify Webhook

Check Telegram's webhook info:

```bash
curl https://api.telegram.org/bot<YOUR_TOKEN>/getWebhookInfo
```

## Rolling Restart

Zero-downtime restart of Pai services:

```bash
cd /opt/pai
./scripts/rolling-restart.sh
```

This restarts:
1. Worker (no downtime - app continues)
2. App (webhook briefly unavailable ~10s)

## Logs and Monitoring

### View All Logs

```bash
cd /opt/pai
./scripts/logs.sh
```

### View Specific Service Logs

```bash
./scripts/logs.sh app        # App service
./scripts/logs.sh worker     # Worker service
./scripts/logs.sh postgres   # Database
./scripts/logs.sh redis      # Redis cache
```

### Follow Logs in Real-Time

```bash
./scripts/logs.sh -f all     # Follow all logs
./scripts/logs.sh -f app     # Follow app logs
```

### Health Check

```bash
curl http://localhost:3000/health
```

Expected response:
```json
{"status":"ok","timestamp":"2024-01-01T00:00:00.000Z"}
```

## Backup and Restore

### Manual Backup

```bash
cd /opt/pai
docker compose run --rm backup
```

Backups are saved to `/opt/pai/backups/` with format `pai_backup_YYYYMMDD_HHMMSS.sql.gz`

### List Backups

```bash
ls -lh /opt/pai/backups/
```

### Restore from Backup

```bash
cd /opt/pai
./scripts/restore.sh /opt/pai/backups/pai_backup_YYYYMMDD_HHMMSS.sql.gz
```

### Automated Backups

Backups run daily at midnight (with 2-hour random delay) via systemd timer.

Check timer status:
```bash
sudo systemctl status pai-backup.timer
```

View backup logs:
```bash
sudo journalctl -u pai-backup.service
```

## Incident Checklist

### Bot Not Responding

1. Check app service: `sudo systemctl status pai-app.service`
2. Check worker service: `sudo systemctl status pai-worker.service`
3. View logs: `./scripts/logs.sh -f all`
4. Restart services: `./scripts/rolling-restart.sh`

### High Latency

1. Check latency metrics: Look for high P95 in `provider_request` stage
2. Check circuit breaker status: May be in fallback mode
3. Verify API keys: Provider may be rejecting requests
4. Check rate limits: May be hitting provider limits

### Database Connection Issues

1. Check postgres: `sudo systemctl status postgresql`
2. Test connection: `docker compose exec postgres pg_isready`
3. Check disk space: `df -h`
4. Check connection limit: `docker compose exec postgres psql -U pai -c "SELECT count(*) FROM pg_stat_activity"`

### Redis Connection Issues

1. Check redis: `sudo systemctl status redis`
2. Test connection: `docker compose exec redis redis-cli ping`
3. Check memory: `docker compose exec redis redis-cli info memory`

### Webhook Delivery Failures

1. Verify webhook: `curl https://api.telegram.org/bot<TOKEN>/getWebhookInfo`
2. Check app logs for webhook errors
3. Verify TLS certificate is valid
4. Check firewall rules

### Recovery Procedures

#### Complete Service Failure

```bash
cd /opt/pai
docker compose down
docker compose up -d
```

#### Reset Database (DANGER!)

```bash
# This deletes ALL data
docker compose down -v
docker volume rm pai_postgres_data
docker compose up -d
```

#### Full Recovery from Backup

```bash
# 1. Stop services
docker compose stop

# 2. Restore database
./scripts/restore.sh /opt/pai/backups/pai_backup_latest.sql.gz

# 3. Restart services
docker compose up -d
```

## Performance Tuning

### Redis Memory

Redis is configured with 256MB maxmemory and LRU eviction. Adjust in `docker-compose.yml`:

```yaml
redis:
  command: redis-server --appendonly yes --maxmemory 512mb --maxmemory-policy allkeys-lru
```

### Worker Concurrency

Adjust in `docker-compose.yml`:

```yaml
worker:
  environment:
    - WORKER_CONCURRENCY=10      # Messages processed concurrently
    - QUEUE_CONCURRENCY=20       # Queue job concurrency
```

### Connection Pooling

The app maintains HTTP connection pools for LLM providers. Adjust in `optimizedClient.ts`:

```typescript
maxConnections: 50,  // Max connections per provider
```

## Security

### API Key Encryption

API keys are encrypted with AES-256-GCM at rest using the `ENCRYPTION_KEY` environment variable.

### Firewall

```bash
# Allow only ports 80, 443, and SSH
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

### Fail2Ban

Install fail2ban to protect against brute force:

```bash
sudo apt install -y fail2ban
sudo systemctl enable fail2ban
sudo systemctl start fail2ban
```
