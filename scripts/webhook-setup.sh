#!/bin/bash
# Pai Telegram Webhook Setup Script
# Usage: ./webhook-setup.sh

set -e

# Configuration
TELEGRAM_API="https://api.telegram.org"
BOT_TOKEN="${TELEGRAM_BOT_TOKEN}"
WEBHOOK_URL="${TELEGRAM_WEBHOOK_URL}"
WEBHOOK_SECRET="${TELEGRAM_WEBHOOK_SECRET:-}"
WEBHOOK_PATH="${TELEGRAM_WEBHOOK_PATH:-/webhook/telegram}"

if [ -z "${BOT_TOKEN}" ]; then
    echo "ERROR: TELEGRAM_BOT_TOKEN environment variable is not set"
    exit 1
fi

if [ -z "${WEBHOOK_URL}" ]; then
    echo "ERROR: TELEGRAM_WEBHOOK_URL environment variable is not set"
    echo "Example: https://yourdomain.com"
    exit 1
fi

FULL_WEBHOOK_URL="${WEBHOOK_URL}${WEBHOOK_PATH}"

echo "Configuring Telegram webhook..."
echo "Bot Token: ${BOT_TOKEN:0:10}..."
echo "Webhook URL: ${FULL_WEBHOOK_URL}"

# Delete any existing webhook first
echo "Deleting existing webhook (if any)..."
curl -s -X POST "${TELEGRAM_API}/bot${BOT_TOKEN}/deleteWebhook" > /dev/null

# Set new webhook
echo "Setting new webhook..."
if [ -n "${WEBHOOK_SECRET}" ]; then
    RESPONSE=$(curl -s -X POST "${TELEGRAM_API}/bot${BOT_TOKEN}/setWebhook" \
        -d "url=${FULL_WEBHOOK_URL}" \
        -d "secret_token=${WEBHOOK_SECRET}")
else
    RESPONSE=$(curl -s -X POST "${TELEGRAM_API}/bot${BOT_TOKEN}/setWebhook" \
        -d "url=${FULL_WEBHOOK_URL}")
fi

echo "Response: ${RESPONSE}"

# Verify webhook
echo "Verifying webhook..."
WEBHOOK_INFO=$(curl -s "${TELEGRAM_API}/bot${BOT_TOKEN}/getWebhookInfo")
echo "${WEBHOOK_INFO}" | jq .

echo ""
echo "Webhook setup complete!"
echo ""
echo "Don't forget to:"
echo "1. Set TELEGRAM_WEBHOOK_SECRET in your environment"
echo "2. Configure your reverse proxy to forward ${WEBHOOK_PATH} to the app"
