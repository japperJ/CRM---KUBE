#!/bin/bash
# =============================================================================
# PostgreSQL Backup Script
# =============================================================================
# Creates daily backups with pg_dump (custom format, compressed)
# Keeps 7 days of backups locally
# Target: RPO < 1 hour, RTO < 30 minutes
# =============================================================================

set -euo pipefail

# Configuration
BACKUP_DIR="${BACKUP_DIR:-/backups}"
DB_NAME="${POSTGRES_DB:-crm}"
DB_USER="${POSTGRES_USER:-crm}"
DB_PASSWORD="${POSTGRES_PASSWORD:-${PGPASSWORD:-secret}}"
DB_HOST="${DB_HOST:-db}"
RETENTION_DAYS=7
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/crm-${DATE}.dump"

# Export password for PostgreSQL commands
export PGPASSWORD="${DB_PASSWORD}"

# Logging function
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"
}

# Ensure backup directory exists
mkdir -p "${BACKUP_DIR}"

log "Starting backup of database: ${DB_NAME}"
log "Backup file: ${BACKUP_FILE}"

# Create backup with pg_dump
# -Fc: Custom format (compressed, allows selective restore)
# -Z9: Maximum compression
# --verbose: Detailed output
# --no-owner: Don't include ownership commands (useful for cross-environment restore)
# --no-acl: Don't include privilege grants

if pg_dump \
    -h "${DB_HOST}" \
    -U "${DB_USER}" \
    -d "${DB_NAME}" \
    -Fc \
    -Z9 \
    --verbose \
    --no-owner \
    --no-acl \
    -f "${BACKUP_FILE}"; then
    
    BACKUP_SIZE=$(du -h "${BACKUP_FILE}" | cut -f1)
    log "✅ Backup completed successfully: ${BACKUP_FILE} (${BACKUP_SIZE})"
    
    # Create latest symlink
    ln -sf "${BACKUP_FILE}" "${BACKUP_DIR}/crm-latest.dump"
    log "Updated latest symlink: ${BACKUP_DIR}/crm-latest.dump"
    
else
    log "❌ Backup failed!"
    rm -f "${BACKUP_FILE}"
    exit 1
fi

# Clean up old backups (keep last 7 days)
log "Cleaning up backups older than ${RETENTION_DAYS} days..."
deleted=$(find "${BACKUP_DIR}" -name "crm-*.dump" -mtime +${RETENTION_DAYS} -delete -print | wc -l)
log "Cleaned up ${deleted} old backup files"

# Log backup statistics
BACKUP_COUNT=$(find "${BACKUP_DIR}" -name "crm-*.dump" | wc -l)
BACKUP_TOTAL_SIZE=$(du -sh "${BACKUP_DIR}" | cut -f1)
log "Backup storage: ${BACKUP_COUNT} files, total size: ${BACKUP_TOTAL_SIZE}"

log "Backup process completed"
