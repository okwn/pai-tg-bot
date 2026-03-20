#!/bin/bash
# Pai Rolling Restart Script
# Performs zero-downtime restart of Pai services

set -e

COMPOSE_FILE="/opt/pai/docker-compose.yml"
ENV_FILE="/opt/pai/.env"

echo "==============================================="
echo "Pai Rolling Restart"
echo "==============================================="
echo ""

# Load environment
if [ -f "${ENV_FILE}" ]; then
    export $(cat "${ENV_FILE}" | grep -v '^#' | xargs)
fi

echo "Step 1: Checking service health..."
if ! docker ps --filter "name=pai-app" --filter "status=running" | grep -q pai-app; then
    echo "ERROR: pai-app is not running"
    exit 1
fi
echo "✓ App service is running"

echo ""
echo "Step 2: Restarting worker (no downtime - app continues serving)..."
docker compose -f "${COMPOSE_FILE}" restart worker
echo "✓ Worker restarted"

echo ""
echo "Step 3: Waiting for worker to reconnect..."
sleep 5

echo ""
echo "Step 4: Checking worker status..."
if docker ps --filter "name=pai-worker" --filter "status=running" | grep -q pai-worker; then
    echo "✓ Worker is running"
else
    echo "⚠ Worker failed to start - check logs with: docker compose -f ${COMPOSE_FILE} logs worker"
fi

echo ""
echo "Step 5: Restarting app (webhook will be briefly unavailable)..."
docker compose -f "${COMPOSE_FILE}" restart app
echo "✓ App restarted"

echo ""
echo "Step 6: Waiting for app to be ready..."
sleep 10

echo ""
echo "Step 7: Verifying app health..."
if curl -sf http://localhost:3000/health > /dev/null; then
    echo "✓ App is healthy"
else
    echo "⚠ App health check failed - check logs with: docker compose -f ${COMPOSE_FILE} logs app"
fi

echo ""
echo "==============================================="
echo "Rolling restart complete!"
echo "==============================================="
