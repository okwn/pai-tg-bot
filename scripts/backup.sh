#!/bin/bash
# Pai Database Backup Script
# Usage: docker compose run --rm backup

set -e

BACKUP_PATH="${BACKUP_PATH:-/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_PATH}/pai_backup_${TIMESTAMP}.sql.gz"

echo "Starting Pai database backup..."
echo "Host: ${POSTGRES_HOST:-postgres}"
echo "Database: ${POSTGRES_DB:-pai}"
echo "Backup path: ${BACKUP_PATH}"

# Ensure backup directory exists
mkdir -p "${BACKUP_PATH}"

# Create backup
echo "Creating backup: ${BACKUP_FILE}"
pg_dump -h "${POSTGRES_HOST:-postgres}" \
        -p "${POSTGRES_PORT:-5432}" \
        -U "${POSTGRES_USER:-pai}" \
        -d "${POSTGRES_DB:-pai}" \
        --no-owner \
        --no-acl \
        | gzip > "${BACKUP_FILE}"

# Verify backup
if [ -f "${BACKUP_FILE}" ]; then
    SIZE=$(stat -f%z "${BACKUP_FILE}" 2>/dev/null || stat -c%s "${BACKUP_FILE}" 2>/dev/null || echo "unknown")
    echo "Backup created successfully: ${BACKUP_FILE} (${SIZE} bytes)"
else
    echo "ERROR: Backup file not created!"
    exit 1
fi

# Clean old backups
echo "Cleaning backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_PATH}" -name "pai_backup_*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete
echo "Cleanup complete"

# List remaining backups
echo "Current backups:"
ls -lh "${BACKUP_PATH}"/pai_backup_*.sql.gz 2>/dev/null || echo "No backups found"

echo "Backup process complete!"
