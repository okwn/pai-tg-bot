#!/bin/bash
# Pai Log Management Script
# View and manage Pai logs

set -e

COMPOSE_FILE="/opt/pai/docker-compose.yml"
DEFAULT_LINES=100

show_usage() {
    echo "Usage: logs.sh [options] [service]"
    echo ""
    echo "Services: app, worker, postgres, redis, all (default: all)"
    echo ""
    echo "Options:"
    echo "  -f, --follow    Follow log output"
    echo "  -n, --lines N  Number of lines to show (default: ${DEFAULT_LINES})"
    echo "  --help         Show this help message"
    echo ""
    echo "Examples:"
    echo "  logs.sh                    # Show all logs"
    echo "  logs.sh app                # Show app logs"
    echo "  logs.sh -f worker          # Follow worker logs"
    echo "  logs.sh -n 500 all         # Show 500 lines of all logs"
}

# Parse arguments
SERVICE="all"
FOLLOW=""
LINES=""

while [[ $# -gt 0 ]]; do
    case $1 in
        -f|--follow)
            FOLLOW="--follow"
            shift
            ;;
        -n|--lines)
            LINES="--tail $2"
            shift 2
            ;;
        --help)
            show_usage
            exit 0
            ;;
        app|worker|postgres|redis)
            SERVICE="$1"
            shift
            ;;
        all)
            SERVICE="all"
            shift
            ;;
        *)
            echo "Unknown option: $1"
            show_usage
            exit 1
            ;;
    esac
done

[ -z "${LINES}" ] && LINES="--tail ${DEFAULT_LINES}"

echo "Viewing logs for: ${SERVICE}"
echo ""

exec docker compose -f "${COMPOSE_FILE} logs ${FOLLOW} ${LINES} ${SERVICE}"
