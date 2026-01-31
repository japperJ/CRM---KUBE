# Production Runbook

This runbook covers the minimum safe operational steps for running the CRM in production using Docker Compose.

## 1. Pre-flight checklist

- [ ] `.env.prod` exists and contains real values (no defaults)
- [ ] `JWT_SECRET`, `REFRESH_SECRET`, and `WEBHOOK_SECRET_KEY` are 32+ chars
- [ ] `SENTRY_DSN` is set (or explicitly unset with a decision documented)
- [ ] Postgres and Redis are on persistent volumes
- [ ] Backups have been tested (see §6)
- [ ] Monitoring stack is running (see §7)

## 2. Start the stack (production)

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

### Verify services

```bash
docker compose ps
curl -s http://localhost:3001/healthz
curl -s http://localhost:4001/healthz
```

## 3. First-time initialization

### Apply migrations

```bash
docker compose run --rm api npx prisma migrate deploy
```

### Apply RLS policies and indexes

```bash
docker compose exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" < db/migrations/0001_rls_and_indexes.sql
```

### Seed admin user (optional)

```bash
docker compose exec backend node -e "(async () => { const { PrismaClient } = await import('@prisma/client'); const bcrypt = (await import('bcryptjs')).default; const prisma = new PrismaClient(); const orgId = '00000000-0000-0000-0000-000000000001'; const email = 'admin@crm.local'; const password = 'Admin123!'; await prisma.organization.upsert({ where: { id: orgId }, update: {}, create: { id: orgId, name: 'Acme Org' } }); const hashedPassword = await bcrypt.hash(password, 10); await prisma.user.upsert({ where: { organizationId_email: { organizationId: orgId, email } }, update: { hashedPassword, role: 'admin', name: 'Admin User' }, create: { organizationId: orgId, email, hashedPassword, role: 'admin', name: 'Admin User' } }); await prisma.$disconnect(); console.log('Seeded admin:', email); })().catch((e) => { console.error(e); process.exit(1); });"
```

## 4. Deploy workflow (updates)

1. **Pull code**
2. **Build**
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.prod build
   ```
3. **Restart**
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.prod up -d
   ```
4. **Verify** with health checks (see §2)

## 5. Rollback procedure

1. Roll back the code to the previous known tag/commit
2. Rebuild images
3. Restart services
4. Verify health checks

If database migrations were applied, restore from the latest backup (see §6).

## 6. Backups & restore

### Run backup manually

```bash
docker compose exec backup sh -c "/scripts/backup.sh"
```

### List backups

```bash
docker compose exec backup sh -c "/scripts/restore.sh --list"
```

### Restore drill (safe target DB)

```bash
docker compose exec backup sh -c "/scripts/restore.sh --target-db crm_restore_test --yes"
```

### Full restore (destructive)

```bash
docker compose exec backup sh -c "/scripts/restore.sh --yes"
```

## 7. Monitoring & alerting

### Start monitoring stack

```bash
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d
```

### Health checks

```bash
curl -s http://localhost:9090/-/healthy
curl -s http://localhost:3000/api/health
```

### Grafana login

- URL: `http://localhost:3000`
- User: `admin`
- Password: `${GRAFANA_PASSWORD}`

## 8. Logs

```bash
docker compose logs -f api
docker compose logs -f backend
docker compose logs -f worker
```

## 9. Incident response checklist

1. Identify impacted service(s)
2. Check health endpoints and logs
3. Verify DB/Redis connectivity
4. Check error tracking (Sentry)
5. Roll back if needed
6. If data integrity is impacted, restore from backup

## 10. Security checklist

- [ ] Secrets rotated on schedule
- [ ] Refresh token rotation enabled
- [ ] Webhook signatures validated by consumers
- [ ] `.env.prod` not stored in source control
