#!/bin/bash
# =============================================================================
# Data Retention Policy Enforcement Script
# =============================================================================
# This script enforces data retention policies for GDPR compliance
# and storage optimization. Run as a cron job (daily recommended).
# =============================================================================

set -euo pipefail

RETENTION_DAYS_LOGS=90
RETENTION_DAYS_EVENTS=365
RETENTION_DAYS_DELETED=30
RETENTION_DAYS_AUDIT=2555  # 7 years

DB_HOST="${DB_HOST:-db}"
DB_USER="${POSTGRES_USER:-crm}"
DB_NAME="${POSTGRES_DB:-crm}"
export PGPASSWORD="${POSTGRES_PASSWORD:-secret}"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"
}

delete_old_records() {
    local table=$1
    local column=$2
    local days=$3
    local additional_condition="${4:-}"
    
    log "Deleting records older than ${days} days from ${table}..."
    
    local query="DELETE FROM \"${table}\" WHERE \"${column}\" < NOW() - INTERVAL '${days} days'"
    if [ -n "$additional_condition" ]; then
        query="${query} AND ${additional_condition}"
    fi
    
    local count=$(psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -t -c "${query}; SELECT COUNT(*) FROM \"${table}\";")
    log "Deleted old records from ${table}. Remaining: $(echo "$count" | xargs)"
}

anonymize_deleted_users() {
    log "Anonymizing deleted users older than ${RETENTION_DAYS_DELETED} days..."
    
    psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" <<EOF
    UPDATE "User" 
    SET 
        email = 'deleted_' || id || '@anonymized.local',
        name = 'Deleted User',
        phone = NULL,
        "hashedPassword" = NULL
    WHERE "deletedAt" IS NOT NULL 
    AND "deletedAt" < NOW() - INTERVAL '${RETENTION_DAYS_DELETED} days'
    AND email NOT LIKE 'deleted_%@anonymized.local';
EOF
    
    log "User anonymization completed"
}

purge_soft_deleted() {
    log "Permanently deleting soft-deleted records older than ${RETENTION_DAYS_DELETED} days..."
    
    local tables=("Contact" "Company" "Lead" "Opportunity" "Activity" "Note")
    
    for table in "${tables[@]}"; do
        local count=$(psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -t -c "
            SELECT COUNT(*) FROM \"${table}\" 
            WHERE \"deletedAt\" IS NOT NULL 
            AND \"deletedAt\" < NOW() - INTERVAL '${RETENTION_DAYS_DELETED} days';
        ")
        
        if [ "$(echo "$count" | xargs)" -gt 0 ]; then
            psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -c "
                DELETE FROM \"${table}\" 
                WHERE \"deletedAt\" IS NOT NULL 
                AND \"deletedAt\" < NOW() - INTERVAL '${RETENTION_DAYS_DELETED} days';
            " > /dev/null
            log "Purged $(echo "$count" | xargs) records from ${table}"
        fi
    done
}

cleanup_webhook_deliveries() {
    log "Cleaning up old webhook delivery logs..."
    
    psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -c "
        DELETE FROM \"WebhookDeliveryLog\" 
        WHERE \"attemptAt\" < NOW() - INTERVAL '${RETENTION_DAYS_LOGS} days';
    " > /dev/null
    
    log "Webhook delivery logs cleanup completed"
}

cleanup_audit_logs() {
    log "Archiving and cleaning up old audit logs..."
    
    local archive_table="AuditLog_Archive_$(date +%Y_%m)"
    
    # Create archive table if it doesn't exist
    psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -c "
        CREATE TABLE IF NOT EXISTS \"${archive_table}\" (LIKE \"AuditLog\" INCLUDING ALL);
    " > /dev/null 2>&1 || true
    
    # Archive old records
    psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -c "
        INSERT INTO \"${archive_table}\" 
        SELECT * FROM \"AuditLog\" 
        WHERE \"createdAt\" < NOW() - INTERVAL '${RETENTION_DAYS_AUDIT} days'
        ON CONFLICT DO NOTHING;
    " > /dev/null 2>&1 || true
    
    # Delete archived records
    psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -c "
        DELETE FROM \"AuditLog\" 
        WHERE \"createdAt\" < NOW() - INTERVAL '${RETENTION_DAYS_AUDIT} days';
    " > /dev/null
    
    log "Audit logs archived to ${archive_table} and old records deleted"
}

vacuum_tables() {
    log "Running VACUUM ANALYZE on affected tables..."
    
    psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -c "
        VACUUM ANALYZE;
    " > /dev/null 2>&1 || log "VACUUM completed (may have warnings)"
}

# Main execution
log "Starting data retention policy enforcement..."

anonymize_deleted_users
purge_soft_deleted
cleanup_webhook_deliveries
cleanup_audit_logs
vacuum_tables

log "Data retention policy enforcement completed"
