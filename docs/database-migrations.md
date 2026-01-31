# Database Migration Strategy & Rollback Procedures

## Overview

This document describes the database migration strategy, rollback procedures, and disaster recovery for the CRM PostgreSQL database.

## Migration Philosophy

1. **Forward-only migrations** - Never edit existing migration files after they're applied
2. **Idempotent operations** - Migrations should be safe to re-run if needed
3. **Transactional safety** - Each migration runs in a transaction where possible
4. **Backward compatibility** - Schema changes should maintain backward compatibility during deployment

## Migration Workflow

### Standard Migration Process

```bash
# 1. Create a new migration (development)
npx prisma migrate dev --name descriptive_name

# 2. Test migration (staging)
npx prisma migrate deploy

# 3. Apply to production
npx prisma migrate deploy
```

### Migration Safety Checklist

Before applying to production:
- [ ] Migration tested in staging environment
- [ ] Backup created before migration (`./db/backup/backup.sh`)
- [ ] Rollback plan documented (see below)
- [ ] Maintenance window scheduled (if needed)
- [ ] Team notified of schema changes

## Rollback Strategies

### Strategy 1: Restore from Backup (Recommended for Production)

**When to use**: Data corruption, failed migration with data loss

**Procedure**:
```bash
# 1. Stop all services
docker compose stop api worker backend

# 2. Restore from backup
./db/backup/restore.sh /backups/crm-YYYYMMDD_HHMMSS.dump --yes

# 3. Mark failed migration as rolled back
npx prisma migrate resolve --rolled-back "20260129120000_migration_name"

# 4. Restart services
docker compose up -d
```

**Recovery Time**: < 30 minutes (RTO)
**Data Loss**: Since last backup (RPO < 24 hours with daily backups)

### Strategy 2: Create Compensating Migration

**When to use**: Schema changes need reversal without data loss

**Procedure**:
```bash
# 1. Create a new migration that reverses the change
npx prisma migrate dev --name revert_previous_change

# 2. In the generated SQL, write the reverse operation
# Example: If you added a column, remove it
# ALTER TABLE "table" DROP COLUMN "column";

# 3. Test in staging
# 4. Deploy to production
```

**Advantage**: No data loss, reversible
**Disadvantage**: Requires planning ahead

### Strategy 3: Manual Schema Fix (Emergency Only)

**When to use**: Production emergency with no backup available

**Procedure**:
```bash
# 1. Connect to database
docker compose exec db psql -U crm -d crm

# 2. Manually fix schema (example: add missing column back)
ALTER TABLE "table" ADD COLUMN "column" TYPE ...;

# 3. Mark migration as resolved
npx prisma migrate resolve --applied "20260129120000_migration_name"
```

**Warning**: High risk, only use when other strategies fail

## Migration Failure Handling

### Detecting Failed Migrations

```bash
# Check migration status
npx prisma migrate status

# Output shows:
# - Applied migrations
# - Pending migrations
# - Failed migrations (marked with X)
```

### Common Failure Scenarios

#### Scenario 1: Migration partially applied

```bash
# Mark as rolled back and retry
npx prisma migrate resolve --rolled-back "20260129120000_migration_name"
npx prisma migrate deploy
```

#### Scenario 2: Migration conflict (dev vs prod schema)

```bash
# Option A: Force reset (DEVELOPMENT ONLY)
npx prisma migrate reset

# Option B: Baseline production (if schemas diverged)
npx prisma migrate resolve --applied "20260129120000_migration_name"
```

#### Scenario 3: Database locked during migration

```bash
# Check for locks
docker compose exec db psql -U crm -c "
  SELECT pid, state, query_start, query
  FROM pg_stat_activity
  WHERE state = 'active';
"

# Kill blocking processes if safe
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE ...;
```

## Disaster Recovery Runbook

### Complete Database Loss

1. **Stop services**:
   ```bash
   docker compose down
   ```

2. **Remove corrupted data**:
   ```bash
   docker volume rm crm_db-data
   ```

3. **Restore from latest backup**:
   ```bash
   docker compose up -d db
   sleep 5
   docker compose exec db /scripts/restore.sh /backups/crm-latest.dump --yes
   ```

4. **Apply pending migrations**:
   ```bash
   docker compose run --rm api npx prisma migrate deploy
   ```

5. **Start all services**:
   ```bash
   docker compose up -d
   ```

### Point-in-Time Recovery (PITR) - Advanced

**Requires**: WAL archiving enabled (see postgresql.conf)

```bash
# Restore base backup
docker compose exec db pg_basebackup -D /backups/base -Fp -Xs -P -v

# Replay WAL files to specific point
docker compose exec db pg_waldump /backups/wal/

# Configure recovery.conf (PostgreSQL < 12) or postgresql.auto.conf (>= 12)
restore_command = 'cp /backups/wal/%f %p'
recovery_target_time = '2026-01-30 14:00:00'
recovery_target_action = 'promote'
```

## Environment-Specific Procedures

### Development
- Migrations can be reset: `npx prisma migrate reset`
- Data loss acceptable
- Fast iteration over safety

### Staging
- Test migrations before production
- Use production-like data volume
- Validate rollback procedures

### Production
- **Never** use `migrate reset` or `migrate dev`
- Always backup before migration
- Use maintenance windows for breaking changes
- Have rollback plan ready before migration
- Monitor during migration

## Monitoring & Alerting

### Key Metrics

- Migration duration (should complete in < 5 minutes)
- Database connections during migration
- Lock wait times
- Backup age (should be < 24 hours)

### Health Checks

```bash
# Database connectivity
docker compose exec db pg_isready -U crm

# Migration status
npx prisma migrate status

# Last backup date
ls -lt /backups/crm-*.dump | head -1
```

## Best Practices Summary

1. **Always backup before production migrations**
2. **Test rollbacks in staging**
3. **Keep migrations small and focused**
4. **Use transactions where possible**
5. **Document breaking changes**
6. **Version control migration files**
7. **Never modify applied migrations**
8. **Use compensating migrations for reversals**
9. **Monitor during migrations**
10. **Have runbook accessible during on-call**

## Contact & Escalation

- **Database issues**: Check this runbook first
- **Migration failures**: Follow rollback strategies above
- **Data corruption**: Restore from backup (Strategy 1)
- **Unable to resolve**: Escalate with collected logs
