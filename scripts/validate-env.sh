#!/bin/bash
# Pai Environment Validation Script
# Run this before starting the application to catch configuration errors

set -e

ERRORS=0

echo "==============================================="
echo "Pai Environment Validation"
echo "==============================================="
echo ""

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

validate_required() {
    local name="$1"
    local value="$2"

    if [ -z "${value}" ]; then
        echo -e "${RED}✗ ${name}${NC} - Required but not set"
        ERRORS=$((ERRORS + 1))
    else
        echo -e "${GREEN}✓ ${name}${NC} - Set"
    fi
}

validate_optional() {
    local name="$1"
    local value="$2"

    if [ -z "${value}" ]; then
        echo -e "${YELLOW}○ ${name}${NC} - Not set (optional)"
    else
        echo -e "${GREEN}✓ ${name}${NC} - Set"
    fi
}

validate_url() {
    local name="$1"
    local value="$2"

    if [ -z "${value}" ]; then
        echo -e "${YELLOW}○ ${name}${NC} - Not set (optional)"
    elif [[ "${value}" =~ ^https?:// ]]; then
        echo -e "${GREEN}✓ ${name}${NC} - Valid URL: ${value}"
    else
        echo -e "${RED}✗ ${name}${NC} - Invalid URL format: ${value}"
        ERRORS=$((ERRORS + 1))
    fi
}

echo "=== Required Variables ==="
validate_required "TELEGRAM_BOT_TOKEN" "${TELEGRAM_BOT_TOKEN}"
validate_required "POSTGRES_PASSWORD" "${POSTGRES_PASSWORD}"

echo ""
echo "=== Database Configuration ==="
validate_optional "POSTGRES_USER" "${POSTGRES_USER:-pai}"
validate_optional "POSTGRES_DB" "${POSTGRES_DB:-pai}"
validate_optional "POSTGRES_HOST" "${POSTGRES_HOST:-postgres}"

echo ""
echo "=== Redis Configuration ==="
validate_optional "REDIS_HOST" "${REDIS_HOST:-redis}"
validate_optional "REDIS_PORT" "${REDIS_PORT:-6379}"

echo ""
echo "=== Telegram Webhook ==="
validate_url "TELEGRAM_WEBHOOK_URL" "${TELEGRAM_WEBHOOK_URL}"
validate_optional "TELEGRAM_WEBHOOK_PATH" "${TELEGRAM_WEBHOOK_PATH:-/webhook/telegram}"
validate_optional "TELEGRAM_WEBHOOK_SECRET" "${TELEGRAM_WEBHOOK_SECRET}"

echo ""
echo "=== LLM Provider API Keys ==="
validate_optional "GROQ_API_KEY" "${GROQ_API_KEY}"
validate_optional "OPENROUTER_API_KEY" "${OPENROUTER_API_KEY}"
validate_optional "OPENAI_API_KEY" "${OPENAI_API_KEY}"
validate_optional "ANTHROPIC_API_KEY" "${ANTHROPIC_API_KEY}"

# Check if at least one API key is set
if [ -z "${GROQ_API_KEY}" ] && [ -z "${OPENROUTER_API_KEY}" ] && [ -z "${OPENAI_API_KEY}" ] && [ -z "${ANTHROPIC_API_KEY}" ]; then
    echo ""
    echo -e "${RED}✗ No LLM API keys set! At least one provider is required.${NC}"
    ERRORS=$((ERRORS + 1))
fi

echo ""
echo "=== Encryption ==="
validate_optional "ENCRYPTION_KEY" "${ENCRYPTION_KEY}"
if [ -n "${ENCRYPTION_KEY}" ] && [ ${#ENCRYPTION_KEY} -ne 64 ]; then
    echo -e "${RED}✗ ENCRYPTION_KEY should be 64 hex characters (32 bytes)${NC}"
    ERRORS=$((ERRORS + 1))
fi

echo ""
echo "=== Bot Settings ==="
validate_optional "BOT_NAME" "${BOT_NAME:-Pai}"
validate_optional "BOT_PERSONA" "${BOT_PERSONA:-pai}"
validate_optional "LLM_PROVIDER" "${LLM_PROVIDER:-groq}"
validate_optional "LATENCY_MODE" "${LATENCY_MODE:-balanced}"

echo ""
echo "=== Validation Summary ==="
if [ ${ERRORS} -gt 0 ]; then
    echo -e "${RED}Found ${ERRORS} error(s). Please fix before starting.${NC}"
    exit 1
else
    echo -e "${GREEN}All validations passed!${NC}"
    exit 0
fi
