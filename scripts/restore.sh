#!/bin/bash
# Pai Database Restore Script
# Usage: docker compose run --rm backup restore <backup_file>

set -e

BACKUP_PATH="${BACKUP_PATH:-/backups}"
BACKUP_FILE="${1:-}"

if [ -z "${BACKUP_FILE}" ]; then
    echo "Usage: restore.sh <backup_file>"
    echo ""
    echo "Available backups:"
    ls -lh "${BACKUP_PATH}"/pai_backup_*.sql.gz 2>/dev/null || echo "No backups found in ${BACKUP_PATH}"
    exit 1
fi

if [ ! -f "${BACKUP_FILE}" ]; then
    echo "ERROR: Backup file not found: ${BACKUP_FILE}"
    exit 1
fi

echo "WARNING: This will overwrite the current database!"
echo "Database: ${POSTGRES_DB:-pai}"
echo "Backup: ${BACKUP_FILE}"
read -p "Continue? (yes/no): " CONFIRM

if [ "${CONFIRM}" != "yes" ]; then
    echo "Restore cancelled"
    exit 0
fi

echo "Starting database restore..."
gunzip -c "${BACKUP_FILE}" | psql -h "${POSTGRES_HOST:-postgres}" \
                                        -p "${POSTGRES_PORT:-5432}" \
                                        -U "${POSTGRES_USER:-pai}" \
                                        -d "${POSTGRES_DB:-pai}"

echo "Restore complete!"
