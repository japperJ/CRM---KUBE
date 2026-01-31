#!/bin/bash
# =============================================================================
# PostgreSQL Restore Script
# =============================================================================
# Restores database from a pg_dump backup file
# WARNING: This will DROP and recreate the database!
# =============================================================================

set -euo pipefail

# Configuration
BACKUP_DIR="${BACKUP_DIR:-/backups}"
DB_NAME="${POSTGRES_DB:-crm}"
DB_USER="${POSTGRES_USER:-crm}"
DB_PASSWORD="${POSTGRES_PASSWORD:-${PGPASSWORD:-secret}}"
DB_HOST="${DB_HOST:-db}"

# Export password for PostgreSQL commands
export PGPASSWORD="${DB_PASSWORD}"

# Logging function
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"
}

# Help function
show_help() {
    cat << EOF
PostgreSQL Restore Script

Usage: $0 [OPTIONS] [BACKUP_FILE]

Options:
  -h, --help              Show this help message
  -l, --list              List available backups
  -y, --yes               Skip confirmation prompt (DANGEROUS)
  --target-db NAME        Restore to a different database name

Arguments:
  BACKUP_FILE             Path to backup file (default: latest backup)

Examples:
  $0 --list                          # List all backups
  $0 /backups/crm-20260130_120000.dump   # Restore specific backup
  $0 --yes                           # Restore latest without confirmation
  $0 --target-db crm_test --yes      # Restore to test database

EOF
}

# Parse arguments
SKIP_CONFIRM=false
TARGET_DB="${DB_NAME}"
BACKUP_FILE=""

while [[ $# -gt 0 ]]; do
    case $1 in
        -h|--help)
            show_help
            exit 0
            ;;
        -l|--list)
            echo "Available backups:"
            ls -lh "${BACKUP_DIR}"/crm-*.dump 2>/dev/null | awk '{print $9, "(" $5 ")", $6, $7, $8}' || echo "No backups found in ${BACKUP_DIR}"
            exit 0
            ;;
        -y|--yes)
            SKIP_CONFIRM=true
            shift
            ;;
        --target-db)
            TARGET_DB="$2"
            shift 2
            ;;
        -*)
            echo "Unknown option: $1"
            show_help
            exit 1
            ;;
        *)
            BACKUP_FILE="$1"
            shift
            ;;
    esac
done

# Use latest backup if none specified
if [[ -z "${BACKUP_FILE}" ]]; then
    BACKUP_FILE="${BACKUP_DIR}/crm-latest.dump"
    if [[ ! -f "${BACKUP_FILE}" ]]; then
        log "❌ No backup file specified and no latest backup found at ${BACKUP_FILE}"
        exit 1
    fi
    log "Using latest backup: ${BACKUP_FILE}"
fi

# Verify backup file exists
if [[ ! -f "${BACKUP_FILE}" ]]; then
    log "❌ Backup file not found: ${BACKUP_FILE}"
    exit 1
fi

# Display backup info
log "Backup file: ${BACKUP_FILE}"
log "Backup size: $(du -h "${BACKUP_FILE}" | cut -f1)"
log "Target database: ${TARGET_DB}"

# Confirmation prompt
if [[ "${SKIP_CONFIRM}" == false ]]; then
    echo ""
    echo "⚠️  WARNING: This will DROP the database '${TARGET_DB}' and restore from backup!"
    echo "   All existing data will be lost!"
    echo ""
    read -p "Are you sure you want to continue? Type 'yes' to proceed: " confirm
    if [[ "${confirm}" != "yes" ]]; then
        log "Restore cancelled by user"
        exit 0
    fi
fi

# Perform restore
log "Starting restore process..."

# Drop and recreate database
log "Dropping database ${TARGET_DB} (if exists)..."
psql -h "${DB_HOST}" -U "${DB_USER}" -d postgres -c "DROP DATABASE IF EXISTS \"${TARGET_DB}\";" || true

log "Creating database ${TARGET_DB}..."
psql -h "${DB_HOST}" -U "${DB_USER}" -d postgres -c "CREATE DATABASE \"${TARGET_DB}\";"

# Restore from backup
# --clean: Drop objects before recreating them
# --no-owner: Skip ownership commands
# --no-acl: Skip privilege grants
# --verbose: Detailed output

log "Restoring data from backup..."
if pg_restore \
    -h "${DB_HOST}" \
    -U "${DB_USER}" \
    -d "${TARGET_DB}" \
    --clean \
    --if-exists \
    --no-owner \
    --no-acl \
    --verbose \
    "${BACKUP_FILE}"; then
    
    log "✅ Restore completed successfully!"
    
    # Show restored tables
    log "Restored tables:"
    psql -h "${DB_HOST}" -U "${DB_USER}" -d "${TARGET_DB}" -c "\dt" || true
    
    # Row counts for main tables
    log "Row counts:"
    psql -h "${DB_HOST}" -U "${DB_USER}" -d "${TARGET_DB}" -t -c "
        SELECT 'organizations: ' || count(*) FROM \"Organization\"
        UNION ALL
        SELECT 'users: ' || count(*) FROM \"User\"
        UNION ALL
        SELECT 'contacts: ' || count(*) FROM \"Contact\"
        UNION ALL
        SELECT 'opportunities: ' || count(*) FROM \"Opportunity\";
    " 2>/dev/null || true
    
else
    log "❌ Restore failed!"
    exit 1
fi

log "Restore process completed"
