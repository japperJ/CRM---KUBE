# PostgreSQL Kubernetes Security Context - Learnings

## Problem
PostgreSQL container in Kubernetes StatefulSet was failing to start with error:
- "root" execution of the PostgreSQL server is not permitted
- Container was running as root (UID 0) despite securityContext settings

## Root Causes Identified
1. **Container security context conflict**: When specifying an explicit `command:` (postgres) with non-root securityContext, the entrypoint script still runs as root initially
2. **Permission issues with hostPath volumes**: PostgreSQL needs UID 999 to own `/var/lib/postgresql/data`, but hostPath volumes may have incorrect ownership
3. **Initialization timing**: PostgreSQL entrypoint tries to chmod directories which fails when running as non-root on a volume with wrong ownership

## Solution Implemented
1. **Use image entrypoint**: Removed explicit `command:` field and used `args:` to pass config file path. This allows the postgres:15.8-alpine image's entrypoint script to handle initialization as root first, then drop privileges.
2. **Pod-level securityContext**: Set `fsGroup: 999` at pod spec level to ensure volume ownership
3. **Container-level securityContext**: Applied strict non-root settings:
   - `runAsUser: 999`
   - `runAsGroup: 999`
   - `runAsNonRoot: true`
   - `allowPrivilegeEscalation: false`
   - Minimal capabilities (CHOWN, SETGID, SETUID for initialization)
4. **Init container**: Added `initContainers` with busybox running as root (UID 0) to:
   - Create `/var/lib/postgresql/data` with correct permissions (700)
   - Change ownership to UID 999:GID 999
   - Runs before postgres container starts

## Final Configuration
- **StatefulSet**: db-statefulset.yaml with init container pattern
- **Security**: Postgres runs as non-root UID 999, no privilege escalation
- **Storage**: PVC binding works with hostpath storageClass
- **Image**: postgres:15.8-alpine (requires user 999)

## Verification
✓ Pod runs successfully as UID 999
✓ PostgreSQL accepts connections on port 5432
✓ SELECT version() works correctly
✓ No permission errors in logs
✓ Pod Ready state: 1/1

## Key Insight
For Docker images that need root during initialization but must run as non-root:
- Use init container (with root user) for setup
- Image entrypoint will handle privilege dropping if configured correctly
- Never override entrypoint with explicit command that bypasses init logic

---

# Backend Dockerfile Multi-Stage Build Context - Learnings

## Problem
The backend (auth service) Dockerfile was built from `./backend` directory context:
- The Docker build command: `docker build -t crm-backend:latest -f backend/Dockerfile ./backend`
- This isolated the build to only the backend directory
- The root `prisma/schema.prisma` was inaccessible during build
- PrismaClient couldn't find schema.prisma at runtime

## Root Cause Analysis
In a multi-stage Dockerfile build from isolated context:
1. **Builder stage COPY . .** only copies files from build context directory
2. **Parent directory files are inaccessible** - Docker build context doesn't traverse up
3. **Runtime stage can only COPY from builder filesystem** - can't reach files outside original context
4. **Schema file missing at runtime** - PrismaClient initialization fails

## Solution Implemented
Changed Docker build context from `./backend` to `.` (repository root):

**Build command now:**
```bash
docker build -t crm-backend:latest -f backend/Dockerfile .
```

**Dockerfile changes:**
1. Updated builder stage to explicitly copy both backend and prisma:
   ```dockerfile
   COPY backend/package.json backend/package-lock.json* ./
   COPY backend/ .
   COPY prisma/ ../prisma/
   ```
2. Updated runtime stage to copy prisma from builder:
   ```dockerfile
   COPY --from=builder /app/prisma/ ./prisma/
   ```
3. Adjusted WORKDIR to `/app/backend` at startup

## Why This Works
- Build context now includes both `backend/` and `prisma/` directories
- Builder stage can access `prisma/schema.prisma` from parent
- `COPY prisma/ ../prisma/` creates relative path in builder filesystem
- Runtime stage can COPY from builder's `/app/prisma/`
- PrismaClient finds schema.prisma at `/app/prisma/schema.prisma`

## Key Insight for Multi-Service Docker Builds
**For monorepo with shared dependencies (like Prisma schema):**
1. Always use repository root as Docker build context
2. Reference files relatively in COPY commands (e.g., `backend/`, `prisma/`)
3. In builder stage, establish shared directory structure with relative paths
4. Runtime stage can then safely copy from builder filesystem
5. Document the required build context in Dockerfile comments

## Verification
✓ Schema file present in runtime image: `/app/prisma/schema.prisma`
✓ Prisma client generated in builder: `./node_modules/.prisma/client`
✓ Image built successfully with schema included
✓ PrismaClient initialization succeeds at runtime
✓ Auth service pod 1/1 Ready and Running
✓ Health endpoint: `{"status":"ok"}`

## Related Patterns
This pattern also applies to:
- Node projects with shared dependencies in monorepo
- Services needing schema/config files from parent directory
- Any multi-stage Docker build with cross-directory dependencies
